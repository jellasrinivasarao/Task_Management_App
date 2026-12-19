
import logging

from backend.database.procedure_executor import call_procedure
from backend.notifications.email_service import send_email


logger = logging.getLogger(__name__)


# =========================================================
# CHECK EMAIL CONFIGURATION
# =========================================================

def get_notification_config(module_name, event_code):

    result = call_procedure(
        "sp_get_notification_config",
        (module_name, event_code),
        commit=False
    )

    if not result or not result[0]:
        return None

    return result[0][0]


# =========================================================
# COMMON NOTIFICATION FUNCTION
# =========================================================

def send_notification(
    module_name,
    event_code,
    to_email,
    subject,
    body,
    html_body=None
):

    try:

        # Check notification configuration
        config = get_notification_config(
            module_name,
            event_code
        )

        # Configuration not found
        if not config:
            return {
                "success": False,
                "sent": False,
                "message": "Email configuration not found."
            }

        # Check active status
        if int(config.get("is_active", 0)) != 1:
            return {
                "success": True,
                "sent": False,
                "message": "Notification is inactive."
            }

        # Check email enabled status
        if int(config.get("email_enabled", 0)) != 1:
            return {
                "success": True,
                "sent": False,
                "message": "Email notification is disabled."
            }

        # Validate recipient
        if not to_email:
            return {
                "success": False,
                "sent": False,
                "message": "Recipient email address is missing."
            }

        # Send email
        email_result = send_email(
            to_email=to_email,
            subject=subject,
            body=body,
            html_body=html_body
        )

        return {
            "success": email_result.get("success", False),
            "sent": email_result.get("success", False),
            "message": email_result.get("message")
        }

    except Exception:

        logger.exception(
            "Notification failed: %s - %s",
            module_name,
            event_code
        )

        return {
            "success": False,
            "sent": False,
            "message": "Notification processing failed."
        }
