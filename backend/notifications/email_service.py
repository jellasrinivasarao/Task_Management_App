
import os
import smtplib
import logging
import ssl

from email.message import EmailMessage
from dotenv import load_dotenv


# =========================================================
# LOAD EMAIL CONFIGURATION
# =========================================================

load_dotenv()

logger = logging.getLogger(__name__)


# =========================================================
# SEND EMAIL
# =========================================================

def send_email(to_email, subject, body, html_body=None):

    if not to_email:
        return {
            "success": False,
            "message": "Recipient email address is required."
        }

    # -----------------------------------------------------
    # SMTP CONFIGURATION
    # -----------------------------------------------------

    smtp_host = os.getenv("SMTP_HOST")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))

    smtp_username = os.getenv("SMTP_USERNAME")
    smtp_password = os.getenv("SMTP_PASSWORD")

    sender_email = os.getenv(
        "SMTP_SENDER_EMAIL",
        smtp_username
    )

    sender_name = os.getenv(
        "SMTP_SENDER_NAME",
        "Task Management System"
    )

    # -----------------------------------------------------
    # VALIDATE CONFIGURATION
    # -----------------------------------------------------

    if not all([
        smtp_host,
        smtp_username,
        smtp_password,
        sender_email
    ]):
        logger.error("SMTP configuration is incomplete.")

        return {
            "success": False,
            "message": "SMTP configuration is incomplete."
        }

    try:

        # -------------------------------------------------
        # PREPARE EMAIL
        # -------------------------------------------------

        message = EmailMessage()

        message["From"] = f"{sender_name} <{sender_email}>"
        message["To"] = to_email
        message["Subject"] = subject

        message.set_content(body)

        if html_body:
            message.add_alternative(
                html_body,
                subtype="html"
            )

        # -------------------------------------------------
        # CREATE SSL CONTEXT
        # -------------------------------------------------

        ssl_context = ssl.create_default_context()

        # -------------------------------------------------
        # SMTP PORT 465 - SSL
        # -------------------------------------------------

        if smtp_port == 465:

            logger.info(
                "Connecting to SMTP server using SSL: %s:%s",
                smtp_host,
                smtp_port
            )

            with smtplib.SMTP_SSL(
                smtp_host,
                smtp_port,
                timeout=30,
                context=ssl_context
            ) as server:

                server.login(
                    smtp_username,
                    smtp_password
                )

                server.send_message(message)

        # -------------------------------------------------
        # SMTP PORT 587 - STARTTLS
        # -------------------------------------------------

        else:

            logger.info(
                "Connecting to SMTP server using STARTTLS: %s:%s",
                smtp_host,
                smtp_port
            )

            with smtplib.SMTP(
                smtp_host,
                smtp_port,
                timeout=30
            ) as server:

                server.ehlo()

                server.starttls(
                    context=ssl_context
                )

                server.ehlo()

                server.login(
                    smtp_username,
                    smtp_password
                )

                server.send_message(message)

        # -------------------------------------------------
        # SUCCESS
        # -------------------------------------------------

        logger.info(
            "Email successfully sent to %s",
            to_email
        )

        return {
            "success": True,
            "message": "Email sent successfully."
        }

    # -----------------------------------------------------
    # SMTP AUTHENTICATION ERROR
    # -----------------------------------------------------

    except smtplib.SMTPAuthenticationError as error:

        logger.exception("SMTP authentication failed.")

        return {
            "success": False,
            "message": (
                "SMTP authentication failed. "
                "Please verify the SMTP username and password "
                "or contact your Zoho administrator."
            )
        }

    # -----------------------------------------------------
    # SMTP RECIPIENT ERROR
    # -----------------------------------------------------

    except smtplib.SMTPRecipientsRefused as error:

        logger.exception("SMTP recipient rejected.")

        return {
            "success": False,
            "message": "SMTP server rejected the recipient email address."
        }

    # -----------------------------------------------------
    # SMTP CONNECTION ERROR
    # -----------------------------------------------------

    except (smtplib.SMTPConnectError, TimeoutError, OSError) as error:

        logger.exception("SMTP connection failed.")

        return {
            "success": False,
            "message": f"SMTP connection failed: {str(error)}"
        }

    # -----------------------------------------------------
    # OTHER EMAIL ERRORS
    # -----------------------------------------------------

    except Exception as error:

        logger.exception("Email sending failed.")

        return {
            "success": False,
            "message": f"Email sending failed: {str(error)}"
        }
