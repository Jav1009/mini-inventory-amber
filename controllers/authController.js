const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../config/db');

// You can still use email util, but send OTP instead of link.
// Example function to add: sendPasswordResetOtp(email, otp)
const emailUtil = require('../utils/email');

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