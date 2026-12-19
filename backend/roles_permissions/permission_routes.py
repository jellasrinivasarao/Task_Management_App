
import logging

from flask import (
    Blueprint,
    render_template,
    session,
    redirect,
    jsonify,
    request
)

from backend.roles_permissions.permission_service import (
    get_role_permissions,
    get_permission_roles,
    get_permission_pages,
    save_role_page_permission
)


# =========================================================
# LOGGER
# =========================================================

logger = logging.getLogger(__name__)


# =========================================================
# BLUEPRINT
# =========================================================

permissions_bp = Blueprint("permissions", __name__)


# =========================================================
# ADMIN AUTHORIZATION
# =========================================================

def admin_required():

    if not session.get("user_id"):
        return jsonify({
            "success": False,
            "message": "Session expired. Please log in again."
        }), 401

    if int(session.get("role_id") or 0) != 1:
        return jsonify({
            "success": False,
            "message": "Access denied. ADMIN permission required."
        }), 403

    return None


# =========================================================
# ROLE PAGE PERMISSION MANAGEMENT SCREEN
# =========================================================

@permissions_bp.route("/role-permissions", methods=["GET"])
def role_permissions_page():

    if not session.get("user_id"):
        return redirect("/login")

    if int(session.get("role_id") or 0) != 1:
        return redirect("/home")

    return render_template(
        "roles_permissions/permissions.html"
    )


# =========================================================
# GET ACTIVE ROLES
# =========================================================

@permissions_bp.route(
    "/api/permissions/roles",
    methods=["GET"]
)
def api_permission_roles():

    auth_error = admin_required()

    if auth_error:
        return auth_error

    try:

        roles = get_permission_roles()

        return jsonify({
            "success": True,
            "roles": roles
        }), 200

    except Exception:

        logger.exception(
            "Unable to retrieve permission roles."
        )

        return jsonify({
            "success": False,
            "message": "Unable to retrieve roles."
        }), 500


# =========================================================
# GET ACTIVE PAGE MASTER
# =========================================================

@permissions_bp.route(
    "/api/permissions/pages",
    methods=["GET"]
)
def api_permission_pages():

    auth_error = admin_required()

    if auth_error:
        return auth_error

    try:

        pages = get_permission_pages()

        return jsonify({
            "success": True,
            "pages": pages
        }), 200

    except Exception:

        logger.exception(
            "Unable to retrieve permission pages."
        )

        return jsonify({
            "success": False,
            "message": "Unable to retrieve pages."
        }), 500


# =========================================================
# GET PERMISSIONS FOR SELECTED ROLE
# =========================================================

@permissions_bp.route(
    "/api/permissions/role/<int:role_id>",
    methods=["GET"]
)
def api_role_permissions(role_id):

    auth_error = admin_required()

    if auth_error:
        return auth_error

    try:

        if role_id <= 0:
            return jsonify({
                "success": False,
                "message": "Invalid role selected."
            }), 400

        permissions = get_role_permissions(role_id)

        return jsonify({
            "success": True,
            "permissions": permissions
        }), 200

    except Exception:

        logger.exception(
            "Unable to retrieve role permissions."
        )

        return jsonify({
            "success": False,
            "message": "Unable to retrieve role permissions."
        }), 500


# =========================================================
# SAVE ROLE PAGE PERMISSION
# =========================================================

@permissions_bp.route(
    "/api/permissions/save",
    methods=["POST"]
)
def api_save_role_permission():

    auth_error = admin_required()

    if auth_error:
        return auth_error

    try:

        data = request.get_json(silent=True) or {}

        # -------------------------------------------------
        # ROLE ID
        # -------------------------------------------------

        try:
            role_id = int(data.get("role_id"))
        except (TypeError, ValueError):
            return jsonify({
                "success": False,
                "message": "Please select a valid role."
            }), 400

        # -------------------------------------------------
        # PAGE ID
        # -------------------------------------------------

        try:
            page_id = int(data.get("page_id"))
        except (TypeError, ValueError):
            return jsonify({
                "success": False,
                "message": "Invalid page selected."
            }), 400

        if role_id <= 0 or page_id <= 0:
            return jsonify({
                "success": False,
                "message": "Invalid role or page selected."
            }), 400

        # -------------------------------------------------
        # PERMISSION FLAGS
        # -------------------------------------------------

        permission_fields = [
            "can_view",
            "can_add",
            "can_edit",
            "can_delete",
            "can_approve",
            "can_upload",
            "can_download"
        ]

        permissions = {}

        for field in permission_fields:

            value = data.get(field, 0)

            if value in (0, False, "0"):
                permissions[field] = 0

            elif value in (1, True, "1"):
                permissions[field] = 1

            else:
                return jsonify({
                    "success": False,
                    "message": (
                        f"Invalid permission value: {field}"
                    )
                }), 400

        # -------------------------------------------------
        # SAVE USING LOGGED-IN ADMIN USER ID
        # -------------------------------------------------

        result = save_role_page_permission(
            role_id=role_id,
            page_id=page_id,
            permissions=permissions,
            user_id=session.get("user_id")
        )

        return jsonify({
            "success": True,
            "message": "Role page permissions saved successfully."
        }), 200

    except ValueError as error:

        return jsonify({
            "success": False,
            "message": str(error)
        }), 400

    except Exception:

        logger.exception(
            "Unable to save role page permissions."
        )

        return jsonify({
            "success": False,
            "message": "Unable to save role page permissions."
        }), 500
