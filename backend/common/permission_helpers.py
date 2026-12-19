
from functools import wraps

from flask import (
    session,
    request,
    redirect,
    jsonify,
    abort
)

from backend.roles_permissions.permission_service import (
    get_role_permissions
)


# =========================================================
# CHECK ROLE-BASED PAGE / ACTION PERMISSION
# =========================================================

def has_page_permission(page_code, action="can_view"):

    allowed_actions = [
        "can_view",
        "can_add",
        "can_edit",
        "can_delete",
        "can_approve",
        "can_upload",
        "can_download"
    ]

    if action not in allowed_actions:
        return False

    role_id = session.get("role_id")

    if not role_id or not session.get("user_id"):
        return False

    permissions = get_role_permissions(int(role_id))

    for permission in permissions:

        if permission.get("page_code") != page_code:
            continue

        can_view = int(permission.get("can_view", 0))

        # View permission is mandatory for every action.
        if can_view != 1:
            return False

        if action == "can_view":
            return True

        return int(permission.get(action, 0)) == 1

    return False


# =========================================================
# COMMON ROLE-BASED PERMISSION DECORATOR
# =========================================================

def require_page_permission(page_code, action="can_view"):

    def decorator(view_function):

        @wraps(view_function)
        def decorated_function(*args, **kwargs):

            # LOGIN CHECK
            if not session.get("user_id"):

                if request.path.startswith("/api/"):
                    return jsonify({
                        "success": False,
                        "message": "Session expired. Please log in again."
                    }), 401

                return redirect("/login")

            # ROLE PERMISSION CHECK
            try:

                permitted = has_page_permission(
                    page_code,
                    action
                )

            except Exception:

                from flask import current_app

                current_app.logger.exception(
                    "Role permission verification failed for page: %s",
                    page_code
                )

                if request.path.startswith("/api/"):
                    return jsonify({
                        "success": False,
                        "message": "Unable to verify permissions."
                    }), 500

                abort(500)

            # ACCESS DENIED
            if not permitted:

                if request.path.startswith("/api/"):
                    return jsonify({
                        "success": False,
                        "message": (
                            "Access denied. You do not have "
                            "the required role permission."
                        )
                    }), 403

                abort(403)

            return view_function(*args, **kwargs)

        return decorated_function

    return decorator
