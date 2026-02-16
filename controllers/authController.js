const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../config/db');

// You can still use email util, but send OTP instead of link.
// Example function to add: sendPasswordResetOtp(email, otp)
const emailUtil = require('../utils/email');
const Email = require('../utils/email');

function signToken(userId) {
    return jwt.sign({ userId }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '1',
    });
}

/**
 * OTP CONFIG
 */
const OTP_LENGTH = 6;
const OTP_EXPIRES_MINUTES = 10;

/**
 * We add a "pepper" so even if DB leaks, OTP hashes are harder to brute force.
 * Put OTP_PEPPER in .env (random string).
 */
function otpPepper() {
    return process.env.OTP_PEPPER || process.env.JWT_SECRET; // fallback, but better to have OTP_PEPPER
}

function generateNumericOtp(len = OTP_LENGTH) {
    // Generate a number from 0 to 999999 and then pad it
    const max = 10 ** len;
    const n = crypto.randomInt(0, max);
    return String(n).padStart(len, '0');
}

function hashOtp(otp) {
    return crypto.createHash('sha256').update(`${otp}.${otpPepper()}`).digest('hex');
}

exports.register = async (req, res, next) => {
    try {
        const { locationCode, firstName, lastName, email, password } = req.body;

        if (!locationCode || !firstName || !lastName || !email || !password) {
            res.status(400);
            throw new Error('locationCode, firstName, lastName, email, password are required');
        }
        const [locRows] = await pool.query(
            `SELECT id FROM locations WHERE code = ? AND is_active = 1`,
            [locationCode]
        );

        if (locRows.length === 0) {
            res.status(400);
            throw new Error('Invalid location code');
        }

        const locationId = locRows[0].id;
        const [existing] = await pool.query(
            `SELECT id FROM users WHERE email = ?`,
            [email]
        );

        if (existing.length > 0) {
            res.status(409);
            throw new Error('Email already registered');
        }

        const password_hash = await bcrypt.hash(password, 10);
        const [result] = await pool.query(
            `INSERT INTO users (location_id, first_name, last_name, email, password_hash, role)
            VALUES (?, ?, ?, ?, ?, 'staff')`,
            [locationId, firstName, lastName, email, password_hash]
        );

        const token = signToken(result.insertId);
        res.status(200).json({
            status: "success",
            message: "Registered successfully",
            data: {
                user: {
                    id: result.insertId,
                    firstName,
                    lastName,
                    email,
                    locationId,
                    role: 'staff'
                },
                token,
            }
        });





    } catch (err) {
        next(err);
    }
};


exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400);
            throw new Error('Email and password are required');
        }

        const [rows] = await pool.query(
            `SELECT id, location_id, first_name, last_name, email, password_hash, role, is_active
       FROM users WHERE email = ? LIMIT 1`,
            [email]
        );

        if (rows.length === 0) {
            res.status(401);
            throw new Error('Invalid credentials');
        }

        const user = rows[0];
        if (user.is_active !== 1) {
            res.status(403);
            throw new Error('Account disabled');
        }

        const ok = await bcrypt.compare(password, user.password_hash);
        if (!ok) {
            res.status(401);
            throw new Error('Invalid credentials');
        }

        const token = signToken(user.id);
        res.status(200).json({
            status: "success",
            message: "Logged in successfully",
            data: {
                token,
                user: {
                    id: user.id,
                    locationId: user.location_id,
                    firstName: user.first_name,
                    lastName: user.last_name,
                    email: user.email,
                    role: user.role,
                },
            },

        });

    } catch (err) {
        next(err);
    }
};

exports.forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400);
            throw new Error('Email is required');
        }
        const [rows] = await pool.query(
            `SELECT id, email, first_name, last_name FROM users WHERE email = ? AND is_active = 1`,
            [email]
        );

        if (rows.length === 0) {
            res.status(200).json({
                status: "success",
                message: "If that email exists, an OTP was already sent",
                data: null
            });
        }
        const user = rows[0];


        //Step 1: Generate the OTP
        const otp = generateNumericOtp(OTP_LENGTH);

        //Step 2: Hash the OTP and store it in the reset_token_hash plus the expiry date
        const otpHash = hashOtp(otp);
        const expires = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);
        await pool.query(
            `UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE id = ?`,
            [otpHash, expires, user.id]
        );

        //Step 3: Send the OTP in an email
        const fullName = `${user.first_name} ${user.last_name}`.trim();
        await new Email({
            full_name: fullName,
            subject: "Reset your password (OTP)",
            email: user.email,
            resetCode: otp
        }).sendPasswordReset();

        //Step 4: Respond with a success message
        return res.status(200).json({
            status: "success",
            message: "OTP was sent",
            data: null
        });

    } catch (err) {
        next(err);
    }
};

exports.resetPassword = async (req, res, next) => {
    try {
        const { email, otp, newPassword } = req.body;

        if (!email || !otp || !newPassword) {
            res.status(400);
            throw new Error('Email, OTP and Password are required');
        }

        const [rows] = await pool.query(
            `SELECT id, email, first_name, last_name, reset_token_hash, reset_token_expires 
            FROM users 
            WHERE email = ? AND is_active = 1`,
            [email]
        );

        if (rows.length === 0) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired OTP",
                data: null
            });
        }
        const user = rows[0];

        if (!user.reset_token_hash || !user.reset_token_expires) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired OTP",
                data: null
            });
        }

        const now = new Date();
        const expires = new Date(user.reset_token_expires);
        if (now > expires) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired OTP",
                data: null
            });
        };

        const otpHash = hashOtp(otp);
        if (otpHash !== user.reset_token_hash) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired OTP",
                data: null
            });
        };

        const new_password = await bcrypt.hash(newPassword, 10);
        await pool.query(
            `UPDATE users 
            SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL
            WHERE id = ?
            `,
            [new_password, user.id]
        );

        return res.status(200).json({
            status: "success",
            message: "Password was reset successfully",
            data: null
        });

    } catch (err) {
        next(err);
    }
};