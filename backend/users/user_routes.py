
import os
import logging
from html import escape

from flask import (
    Blueprint,
    render_template,
    session,
    jsonify,
    request
)

from dotenv import load_dotenv

from backend.users.user_service import (
    get_user_roles,
    get_all_spocs,
    get_user_list,
    get_user_details,
    create_user,
    update_user,
    update_user_status
)

from backend.notifications.notification_service import send_notification

from backend.common.permission_helpers import require_page_permission


# =========================================================
# LOAD ENVIRONMENT CONFIGURATION
# =========================================================

load_dotenv()

logger = logging.getLogger(__name__)


# =========================================================
# BLUEPRINT
# =========================================================

users_bp = Blueprint("users", __name__)


# =========================================================
# USER MANAGEMENT PAGE
# =========================================================

@users_bp.route("/users", methods=["GET"])
@require_page_permission("USER_MGMT", "can_view")
def users_page():

    return render_template("users/users.html")


# =========================================================
# COMMON USER EMAIL NOTIFICATION
# =========================================================

def notify_user(
    event_code,
    full_name,
    email,
    username=None,
    password=None
):

    if not email:

        logger.warning(
            "User notification skipped: recipient email missing."
        )

        return {
            "success": False,
            "sent": False,
            "message": "Recipient email is missing."
        }

    # -----------------------------------------------------
    # APPLICATION LOGIN URL
    # -----------------------------------------------------

    base_url = os.getenv("BASE_URL", "").strip().rstrip("/")

    login_url = f"{base_url}/login" if base_url else ""

    if not login_url:
        logger.warning(
            "BASE_URL is missing in environment configuration."
        )

    # -----------------------------------------------------
    # EVENT SUBJECTS
    # -----------------------------------------------------

    subject_map = {

        "USER_CREATED": "Welcome to Task Management System",

        "USER_UPDATED": "Your User Account Details Have Been Updated",

        "USER_ACTIVATED": "Your User Account Has Been Activated",

        "USER_DEACTIVATED": "Your User Account Has Been Deactivated"
    }

    subject = subject_map.get(
        event_code,
        "Task Management System Notification"
    )

    safe_name = full_name or ""
    safe_username = username or ""

    # -----------------------------------------------------
    # USER CREATED EMAIL
    # -----------------------------------------------------

    if event_code == "USER_CREATED":

        if not password:

            password_text = (
                "Please contact your administrator for your password."
            )

        else:

            password_text = password

        body = f"""
Hello {safe_name},

Welcome to Task Management System.

Your user account has been created successfully.

LOGIN DETAILS
----------------------------------------

Full Name       : {safe_name}
Username        : {safe_username}
Password        : {password_text}
Login URL       : {login_url or 'Not configured'}

----------------------------------------

Please use the above credentials to log in to the application.

For security, please change your password after your first login.

Regards,
Task Management Team
"""

        html_body = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
</head>

<body style="
    margin:0;
    padding:20px;
    font-family:Arial,sans-serif;
    color:#334155;
    background:#f1f5f9;
">

<div style="
    max-width:650px;
    margin:auto;
    background:#ffffff;
    border-radius:10px;
    overflow:hidden;
    border:1px solid #e2e8f0;
">

    <div style="
        background:#1e3a8a;
        color:#ffffff;
        padding:25px;
        text-align:center;
    ">
        <h2 style="margin:0;">
            Task Management System
        </h2>

        <p style="margin:8px 0 0;">
            Welcome to the Application
        </p>
    </div>

    <div style="padding:25px;">

        <h3>Hello {escape(safe_name)},</h3>

        <p>
            Your user account has been created successfully.
            Please find your login details below.
        </p>

        <h3 style="color:#1e3a8a;">
            Login Details
        </h3>

        <table style="
            width:100%;
            border-collapse:collapse;
        ">

            <tr>
                <td style="padding:10px;border:1px solid #ddd;">
                    <b>Full Name</b>
                </td>

                <td style="padding:10px;border:1px solid #ddd;">
                    {escape(safe_name)}
                </td>
            </tr>

            <tr>
                <td style="padding:10px;border:1px solid #ddd;">
                    <b>Username</b>
                </td>

                <td style="padding:10px;border:1px solid #ddd;">
                    {escape(safe_username)}
                </td>
            </tr>

            <tr>
                <td style="
                    padding:10px;
                    border:1px solid #ddd;
                    word-break:break-word;
                ">
                    <b>Password</b>
                </td>

                <td style="
                    padding:10px;
                    border:1px solid #ddd;
                    word-break:break-word;
                ">
                    {escape(password_text)}
                </td>
            </tr>

        </table>

        <div style="
            text-align:center;
            margin:25px 0;
        ">
            {
                f'''
                <a href="{escape(login_url, quote=True)}"
                   style="
                       display:inline-block;
                       padding:13px 25px;
                       background:#2563eb;
                       color:#ffffff;
                       text-decoration:none;
                       border-radius:6px;
                       font-weight:bold;
                   ">
                    Login to Application
                </a>
                '''
                if login_url else
                '<p>Login URL is not configured.</p>'
            }
        </div>

        <p>
            Please change your password after your first login.
        </p>

        <p>
            Regards,<br>
            <b>Task Management Team</b>
        </p>

    </div>

</div>

</body>
</html>
"""

    # -----------------------------------------------------
    # USER UPDATED EMAIL
    # -----------------------------------------------------

    elif event_code == "USER_UPDATED":

        body = f"""
Hello {safe_name},

Your user account details have been updated successfully.

Username: {safe_username}
Login URL: {login_url}

Regards,
Task Management Team
"""

        html_body = f"""
<html>
<body style="font-family:Arial,sans-serif;color:#334155;">

<h2>Task Management System</h2>

<p>Hello {escape(safe_name)},</p>

<p>Your user account details have been updated successfully.</p>

<p><b>Username:</b> {escape(safe_username)}</p>

<p>
    <b>Login URL:</b>
    {
        f'<a href="{escape(login_url, quote=True)}">Login Here</a>'
        if login_url else 'Not configured'
    }
</p>

<p>Regards,<br>Task Management Team</p>

</body>
</html>
"""

    # -----------------------------------------------------
    # USER ACTIVATED EMAIL
    # -----------------------------------------------------

    elif event_code == "USER_ACTIVATED":

        body = f"""
Hello {safe_name},

Your user account has been activated.

You can now log in to the application.

Username: {safe_username}
Login URL: {login_url}

Regards,
Task Management Team
"""

        html_body = f"""
<html>
<body style="font-family:Arial,sans-serif;color:#334155;">

<h2>Account Activated</h2>

<p>Hello {escape(safe_name)},</p>

<p>Your user account has been activated successfully.</p>

<p><b>Username:</b> {escape(safe_username)}</p>

<p>
    <b>Login URL:</b>
    {
        f'<a href="{escape(login_url, quote=True)}">Login Here</a>'
        if login_url else 'Not configured'
    }
</p>

<p>Regards,<br>Task Management Team</p>

</body>
</html>
"""

    # -----------------------------------------------------
    # USER DEACTIVATED EMAIL
    # -----------------------------------------------------

    elif event_code == "USER_DEACTIVATED":

        body = f"""
Hello {safe_name},

Your user account has been deactivated.

You will no longer be able to log in to the application.

Please contact your administrator for assistance.

Regards,
Task Management Team
"""

        html_body = f"""
<html>
<body style="font-family:Arial,sans-serif;color:#334155;">

<h2>Account Deactivated</h2>

<p>Hello {escape(safe_name)},</p>

<p>Your user account has been deactivated.</p>

<p>Please contact your administrator for assistance.</p>

<p>Regards,<br>Task Management Team</p>

</body>
</html>
"""

    else:

        logger.warning(
            "Unknown user notification event: %s",
            event_code
        )

        return {
            "success": False,
            "sent": False,
            "message": "Unknown notification event."
        }

    # -----------------------------------------------------
    # SEND EMAIL USING COMMON NOTIFICATION SERVICE
    # -----------------------------------------------------

    try:

        result = send_notification(
            module_name="USER",
            event_code=event_code,
            to_email=email,
            subject=subject,
            body=body,
            html_body=html_body
        )

        if result and result.get("sent"):

            logger.info(
                "User notification sent successfully: %s",
                event_code
            )

        else:

            logger.warning(
                "User notification not sent: %s - %s",
                event_code,
                result.get("message") if result else "No response"
            )

        return result

    except Exception:

        logger.exception(
            "User email notification failed: %s",
            event_code
        )

        return {
            "success": False,
            "sent": False,
            "message": "User email notification failed."
        }


# =========================================================
# GET ROLE MASTER
# Permission: USER_MGMT - can_view
# =========================================================

@users_bp.route("/api/users/roles", methods=["GET"])
@require_page_permission("USER_MGMT", "can_view")
def api_user_roles():

    try:

        roles = get_user_roles(session.get("user_id"))

        return jsonify({
            "success": True,
            "roles": roles
        }), 200

    except Exception:

        logger.exception("Unable to retrieve user roles.")

        return jsonify({
            "success": False,
            "message": "Unable to retrieve roles."
        }), 500


# =========================================================
# GET ACTIVE SPOCS
# Permission: USER_MGMT - can_view
# =========================================================

@users_bp.route("/api/users/spocs", methods=["GET"])
@require_page_permission("USER_MGMT", "can_view")
def api_user_spocs():

    try:

        spocs = get_all_spocs()

        return jsonify({
            "success": True,
            "spocs": spocs
        }), 200

    except Exception:

        logger.exception("Unable to retrieve SPOC records.")

        return jsonify({
            "success": False,
            "message": "Unable to retrieve SPOC records."
        }), 500


# =========================================================
# GET USER LIST
# Permission: USER_MGMT - can_view
# =========================================================

@users_bp.route("/api/users/list", methods=["GET"])
@require_page_permission("USER_MGMT", "can_view")
def api_user_list():

    try:

        users = get_user_list(session.get("user_id"))

        return jsonify({
            "success": True,
            "users": users
        }), 200

    except Exception:

        logger.exception("Unable to retrieve user list.")

        return jsonify({
            "success": False,
            "message": "Unable to retrieve user records."
        }), 500


# =========================================================
# GET USER DETAILS
# Permission: USER_MGMT - can_view
# =========================================================

@users_bp.route(
    "/api/users/details/<int:user_id>",
    methods=["GET"]
)
@require_page_permission("USER_MGMT", "can_view")
def api_user_details(user_id):

    try:

        user = get_user_details(
            user_id,
            session.get("user_id")
        )

        if not user:

            return jsonify({
                "success": False,
                "message": "User not found."
            }), 404

        return jsonify({
            "success": True,
            "user": user
        }), 200

    except Exception:

        logger.exception("Unable to retrieve user details.")

        return jsonify({
            "success": False,
            "message": "Unable to retrieve user details."
        }), 500


# =========================================================
# CREATE USER
# Permission: USER_MGMT - can_add
# =========================================================

@users_bp.route(
    "/api/users/create",
    methods=["POST"]
)
@require_page_permission("USER_MGMT", "can_add")
def api_create_user():

    try:

        data = request.get_json(silent=True) or {}

        # -------------------------------------------------
        # GET INPUT VALUES
        # -------------------------------------------------

        username = data.get("username")
        password = data.get("password")
        full_name = data.get("full_name")
        email = data.get("email")

        # -------------------------------------------------
        # CREATE USER IN DATABASE
        # -------------------------------------------------

        result = create_user(
            username=username,
            password=password,
            full_name=full_name,
            email=email,
            role_id=data.get("role_id"),
            spoc_id=data.get("spoc_id"),
            created_by=session.get("user_id")
        )

        # -------------------------------------------------
        # SEND NEW USER EMAIL
        # -------------------------------------------------

        notify_user(
            event_code="USER_CREATED",
            full_name=full_name,
            email=email,
            username=username,
            password=password
        )

        # -------------------------------------------------
        # RESPONSE
        # -------------------------------------------------

        return jsonify({
            "success": True,
            "message": result.get(
                "message",
                "User created successfully."
            ),
            "user_id": result.get("user_id")
        }), 201

    except ValueError as error:

        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception as error:

        logger.exception("User creation failed.")

        message = str(error)

        if "already exists" in message.lower():

            return jsonify({
                "success": False,
                "message": message
            }), 409

        return jsonify({
            "success": False,
            "message": (
                "Unable to create user. "
                "Please verify the entered details."
            )
        }), 500


# =========================================================
# UPDATE USER
# Permission: USER_MGMT - can_edit
# =========================================================

@users_bp.route(
    "/api/users/update/<int:user_id>",
    methods=["PUT"]
)
@require_page_permission("USER_MGMT", "can_edit")
def api_update_user(user_id):

    try:

        data = request.get_json(silent=True) or {}

        result = update_user(
            target_user_id=user_id,
            username=data.get("username"),
            password=data.get("password"),
            full_name=data.get("full_name"),
            email=data.get("email"),
            role_id=data.get("role_id"),
            spoc_id=data.get("spoc_id"),
            updated_by=session.get("user_id")
        )

        # -------------------------------------------------
        # SEND UPDATE NOTIFICATION
        # -------------------------------------------------

        notify_user(
            event_code="USER_UPDATED",
            full_name=data.get("full_name"),
            email=data.get("email"),
            username=data.get("username")
        )

        return jsonify({
            "success": True,
            "message": result.get(
                "message",
                "User updated successfully."
            )
        }), 200

    except ValueError as error:

        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception as error:

        logger.exception("User update failed.")

        message = str(error)

        if "already exists" in message.lower():

            return jsonify({
                "success": False,
                "message": message
            }), 409

        return jsonify({
            "success": False,
            "message": (
                "Unable to update user. "
                "Please verify the entered details."
            )
        }), 500


# =========================================================
# ACTIVATE / DEACTIVATE USER
# Permission: USER_MGMT - can_delete
# =========================================================

@users_bp.route(
    "/api/users/status/<int:user_id>",
    methods=["PUT"]
)
@require_page_permission("USER_MGMT", "can_delete")
def update_user_status_route(user_id):

    try:

        data = request.get_json(silent=True) or {}

        if "is_active" not in data:

            return jsonify({
                "success": False,
                "message": "User status is required."
            }), 400

        status = data.get("is_active")

        if status not in (0, 1, False, True):

            return jsonify({
                "success": False,
                "message": "Invalid user status."
            }), 400

        # -------------------------------------------------
        # GET EXISTING USER DETAILS
        # -------------------------------------------------

        target_user = get_user_details(
            user_id,
            session.get("user_id")
        )

        if not target_user:

            return jsonify({
                "success": False,
                "message": "User not found."
            }), 404

        old_status = int(target_user.get("is_active", 0))
        new_status = int(status)

        # -------------------------------------------------
        # UPDATE USER STATUS
        # -------------------------------------------------

        result = update_user_status(
            target_user_id=user_id,
            is_active=new_status,
            updated_by=session["user_id"]
        )

        # -------------------------------------------------
        # SEND NOTIFICATION ONLY IF STATUS CHANGED
        # -------------------------------------------------

        if old_status != new_status:

            event_code = (
                "USER_ACTIVATED"
                if new_status == 1
                else "USER_DEACTIVATED"
            )

            notify_user(
                event_code=event_code,
                full_name=target_user.get("full_name"),
                email=target_user.get("email"),
                username=target_user.get("username")
            )

        return jsonify({
            "success": True,
            "message": result.get(
                "message",
                "User status updated successfully."
            )
        }), 200

    except ValueError as error:

        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception:

        logger.exception("User status update failed.")

        return jsonify({
            "success": False,
            "message": "Unable to update user status."
        }), 500
