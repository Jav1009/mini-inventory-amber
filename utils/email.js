const nodemailer = require('nodemailer');

class Email {
    constructor (data, url = null){
        this.to = data.email;
        this.subject = data.subject;
        this.from = process.env.EMAIL_FROM;
        this.url = url;
        this.fullname = data.full_name;
        this.resetCode = data.resetCode;
    }

    // Email transporter configuration (Mailtrap for testing)
    createMailTransport() {
        if (process.env.NODE_ENV !== 'production') {
            return nodemailer.createTransport({
                host: 'sandbox.smtp.mailtrap.io',
                port: 2525,
                auth: {
                    user: process.env.MAILTRAP_USER,
                    pass: process.env.MAILTRAP_PASS
                }
            });
        } else {
             return nodemailer.createTransport({
                host: process.env.EMAIL_HOST,
                port: process.env.EMAIL_PORT,
                auth: {
                    user: process.env.EMAIL_USER,
                    pass: process.env.EMAIL_PASS
                }
            });
        }
    }


// This is where we send the email for a password change
 async sendPasswordChangeEmail (){
    const emailTransporter = this.createMailTransport();


    await emailTransporter.sendMail({
        from: this.from,
        to: this.to,
        subject: this.subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #667EEA;">Password Changed</h2>
            <p>Hello ${this.fullname},</p>
            <p>Your password has been changed successfully.</p>
            <p><strong>Change Date:</strong> ${new Date().toLocaleString()}</p>
            <p>If you did not make this change, please contact support immediately.</p>
            <hr style="border: 1px solid #eee; margin: 20px 0;">
            <p style="color: #666; font-size: 12px;">
              This is an automated message from Notes App. Please do not reply to this email.
            </p>
          </div>
        `
      });

 }



 async sendPasswordReset() {
  const emailTransporter = this.createMailTransport();

  await emailTransporter.sendMail({
    from: this.from,
    to: this.to,
    subject: "Reset Your Password",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #667EEA;">Password Reset Request</h2>
        <p>Hello ${this.fullname},</p>
        <p>We received a request to reset your password.</p>
        
        <p style="font-size:18px;">
          <strong>Your Reset Code:</strong>
        </p>

        <div style="
          background:#f4f6ff;
          padding:15px;
          text-align:center;
          font-size:24px;
          letter-spacing:4px;
          font-weight:bold;
          color:#333;
          border-radius:8px;">
          ${this.resetCode}
        </div>
        <p style="margin-top:20px;">
          This code will expire in <strong>10 minutes</strong>.
        </p>

        <p>If you did not request this reset, you can safely ignore this email.</p>

        <hr style="border: 1px solid #eee; margin: 20px 0;">
        <p style="color: #666; font-size: 12px;">
          This is an automated message from Mini Inventory App. Please do not reply.
        </p>
      </div>
    `
  });
}
}

module.exports = Email;