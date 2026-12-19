
import logging

from flask import (
    Blueprint,
    render_template,
    request,
    jsonify,
    session,
    current_app
)
from backend.tasks import task_service
from backend.users import user_service
from backend.tasks import task_update_service
from backend.common.permission_helpers import require_page_permission
from backend.roles_permissions.permission_service import get_role_permissions


task_update_bp = Blueprint("task_update", __name__)


# =========================================================
# CONFIGURATION
# =========================================================

TASK_UPDATE_PAGE_CODE = "TASK_UPDATES"


# =========================================================
# COMMON RESPONSE HELPERS
# =========================================================

def success_response(data=None, message="Success"):
    return jsonify({
        "success": True,
        "message": message,
        "data": data if data is not None else []
    })


def error_response(message, status_code=400):
    return jsonify({
        "success": False,
        "message": message
    }), status_code


def get_logged_in_user_id():
    user_id = session.get("user_id")

    if not user_id:
        return None

    return int(user_id)


def optional_int(value, field_name):
    if value is None or value == "":
        return None

    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValueError(
            "Invalid {} value.".format(field_name)
        )


def get_filter_params():
    return {
        "search": request.args.get("search") or None,

        "category_id": optional_int(
            request.args.get("category_id"), "Category"
        ),

        "priority_id": optional_int(
            request.args.get("priority_id"), "Priority"
        ),

        "state_id": optional_int(
            request.args.get("state_id"), "State"
        ),

        "status_id": optional_int(
            request.args.get("status_id"), "Status"
        ),

        "source_id": optional_int(
            request.args.get("source_id"), "Source"
        ),

        "vendor_id": optional_int(
            request.args.get("vendor_id"), "Vendor"
        ),

        "created_by": optional_int(
            request.args.get("created_by"), "Created By"
        ),

        "created_date_from": (
            request.args.get("created_date_from") or None
        ),

        "created_date_to": (
            request.args.get("created_date_to") or None
        ),

        "start_date_from": (
            request.args.get("start_date_from") or None
        ),

        "start_date_to": (
            request.args.get("start_date_to") or None
        ),

        "target_date_from": (
            request.args.get("target_date_from") or None
        ),

        "target_date_to": (
            request.args.get("target_date_to") or None
        ),

        "spoc_filter": optional_int(
            request.args.get("spoc_filter"), "SPOC"
        ),

        "page_number": int(
            request.args.get("page_number", 1)
        ),

        "page_size": int(
            request.args.get("page_size", 10)
        )
    }


# =========================================================
# TASK UPDATE PAGE
# =========================================================

# @task_update_bp.route("/task-update", methods=["GET"])
# @require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
# def task_update_page():

#     return render_template(
#         "tasks/task_updates.html",
#         page_title="Task Update"
#     )
# =========================================================
# TASK UPDATE PAGE
# =========================================================

@task_update_bp.route("/task-update", methods=["GET"])
@require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
def task_update_page():

    role_id = session.get("role_id")

    # Get permissions using the existing permission system
    permissions = get_role_permissions(role_id)

    # Find Task Update page permissions
    task_update_permissions = next(
        (
            permission
            for permission in permissions
            if permission.get("page_code") == TASK_UPDATE_PAGE_CODE
        ),
        {}
    )

    return render_template(
        "tasks/task_updates.html",
        page_title="Task Update",
        task_update_permissions=task_update_permissions
    )

# =========================================================
# TASK UPDATE GRID
# =========================================================

@task_update_bp.route(
    "/api/task-update/list",
    methods=["GET"]
)
@require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
def get_task_update_list():

    try:
        user_id = get_logged_in_user_id()

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        filters = get_filter_params()

        if filters["page_number"] < 1:
            return error_response("Invalid page number.")

        if filters["page_size"] < 1:
            return error_response("Invalid page size.")

        if filters["page_size"] > 100:
            filters["page_size"] = 100

        data = task_update_service.get_task_update_list(
            user_id=user_id,
            **filters
        )

        return success_response(
            data,
            "Task update list loaded successfully."
        )

    except (TypeError, ValueError) as error:
        return error_response(str(error))

    except Exception:
        logging.exception(
            "Unable to load Task Update list"
        )

        return error_response(
            "Unable to load task update list.",
            500
        )


# =========================================================
# TASK UPDATE DETAILS AND HISTORY
# =========================================================

@task_update_bp.route(
    "/api/task-update/details/<int:task_id>",
    methods=["GET"]
)
@require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
def get_task_update_details(task_id):

    try:
        user_id = get_logged_in_user_id()

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        if task_id <= 0:
            return error_response("Invalid task ID.")

        data = task_update_service.get_task_update_details(
            user_id=user_id,
            task_id=task_id
        )

        task_rows = data.get("task", [])

        # Successful result set 1 must contain task_id.
        # Failure result set contains success and message.
        if not task_rows or not task_rows[0].get("task_id"):

            message = "Task not found or access denied."

            if task_rows:
                message = task_rows[0].get(
                    "message",
                    message
                )

            return error_response(message, 404)

        return success_response(
            data,
            "Task details and history loaded successfully."
        )

    except Exception:
        logging.exception(
            "Unable to load Task Update details for task ID %s",
            task_id
        )

        return error_response(
            "Unable to load task details.",
            500
        )


# =========================================================
# SAVE TASK UPDATE
# =========================================================

@task_update_bp.route(
    "/api/task-update/save",
    methods=["POST"]
)
@require_page_permission(TASK_UPDATE_PAGE_CODE, "can_edit")
def save_task_update():

    data = request.get_json(silent=True) or {}

    try:
        user_id = get_logged_in_user_id()

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        task_id = optional_int(
            data.get("task_id"),
            "Task ID"
        )

        status_id = optional_int(
            data.get("status_id"),
            "Status"
        )

        remarks = data.get("remarks")

        if not task_id or task_id <= 0:
            return error_response(
                "Valid Task ID is required."
            )

        if not status_id or status_id <= 0:
            return error_response(
                "Please select a status."
            )

        if remarks is not None and not isinstance(remarks, str):
            return error_response(
                "Invalid remarks value."
            )

        result = task_update_service.save_task_update(
            user_id=user_id,
            task_id=task_id,
            status_id=status_id,
            remarks=remarks
        )

        # Stored procedure returns:
        # success = 1 -> saved
        # success = 0 -> failed

        if not result:
            return error_response(
                "No response received from the database.",
                500
            )

        procedure_success = int(
            result.get("success", 0)
        )

        procedure_message = result.get(
            "message",
            "Unable to save task update."
        )

        if procedure_success != 1:
            return error_response(
                procedure_message,
                400
            )

        return success_response(
            result,
            procedure_message
        )

    except (TypeError, ValueError) as error:
        return error_response(str(error))

    except Exception:
        logging.exception(
            "Unable to save Task Update"
        )

        return error_response(
            "Unable to save task update.",
            500
        )


# =========================================================
# TASK UPDATE - FILTER MASTER APIs
# =========================================================

# @task_update_bp.route(
#     "/api/task-update/masters",
#     methods=["GET"]
# )
# @require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
# def get_task_update_masters():

#     try:
#         # logging.info("TASK UPDATE SESSION: %s", dict(session))

#         user_id = get_logged_in_user_id()

#         # logging.info("TASK UPDATE USER ID: %s", user_id)

#         if not user_id:
#             return error_response(
#                 "Session expired. Please login again.",
#                 401
#             )

#         role_id = int(session.get("role_id", 0))

#         masters = {
#             "categories": task_service.get_categories(),
#             "priorities": task_service.get_priorities(),
#             "states": task_service.get_states(),
#             "statuses": task_service.get_status_master(),
#             "sources": task_service.get_sources(),
#             "vendors": task_service.get_vendors(),
#             "users": user_service.get_user_list(user_id),
#             "spocs": (
#                 task_service.get_all_spocs()
#                 if role_id == 1 else []
#             )
#         }

#         return success_response(
#             masters,
#             "Task Update master data loaded successfully."
#         )

#     except Exception:
#         logging.exception(
#             "Unable to load Task Update masters"
#         )

#         return error_response(
#             "Unable to load Task Update master data.",
#             500
#         )

# =========================================================
# TASK UPDATE - FILTER MASTER APIs
# =========================================================


@task_update_bp.route(
    "/api/task-update/masters",
    methods=["GET"]
)
@require_page_permission(TASK_UPDATE_PAGE_CODE, "can_view")
def get_task_update_masters():

    try:
        # -------------------------------------------------
        # 1. CHECK LOGIN SESSION
        # -------------------------------------------------

        current_app.logger.info(
            "TASK UPDATE MASTERS: Checking user session"
        )

        current_app.logger.info(
            "TASK UPDATE SESSION: %s",
            {
                "user_id": session.get("user_id"),
                "role_id": session.get("role_id")
            }
        )

        user_id = get_logged_in_user_id()

        current_app.logger.info(
            "TASK UPDATE USER ID: %s",
            user_id
        )

        if not user_id:
            return error_response(
                "Session expired. Please login again.",
                401
            )

        role_id = int(session.get("role_id", 0))

        current_app.logger.info(
            "TASK UPDATE ROLE ID: %s",
            role_id
        )

        # -------------------------------------------------
        # 2. LOAD MASTER DATA
        # -------------------------------------------------

        masters = {}

        # Categories
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading categories"
        )
        masters["categories"] = task_service.get_categories()
        current_app.logger.info(
            "TASK UPDATE MASTERS: Categories loaded"
        )

        # Priorities
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading priorities"
        )
        masters["priorities"] = task_service.get_priorities()
        current_app.logger.info(
            "TASK UPDATE MASTERS: Priorities loaded"
        )

        # States
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading states"
        )
        masters["states"] = task_service.get_states()
        current_app.logger.info(
            "TASK UPDATE MASTERS: States loaded"
        )

        # Statuses
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading statuses"
        )
        masters["statuses"] = task_service.get_status_master()
        current_app.logger.info(
            "TASK UPDATE MASTERS: Statuses loaded"
        )

        # Sources
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading sources"
        )
        masters["sources"] = task_service.get_sources()
        current_app.logger.info(
            "TASK UPDATE MASTERS: Sources loaded"
        )

        # Vendors
        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading vendors"
        )
        masters["vendors"] = task_service.get_vendors()
        current_app.logger.info(
            "TASK UPDATE MASTERS: Vendors loaded"
        )

        # -------------------------------------------------
        # 3. USERS - ADMIN ONLY
        # -------------------------------------------------

        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading users"
        )

        if role_id == 1:
            masters["users"] = user_service.get_user_list(user_id)
        else:
            masters["users"] = []

        current_app.logger.info(
            "TASK UPDATE MASTERS: Users loaded"
        )

        # -------------------------------------------------
        # 4. SPOCS - ADMIN ONLY
        # -------------------------------------------------

        current_app.logger.info(
            "TASK UPDATE MASTERS: Loading SPOCs"
        )

        if role_id == 1:
            masters["spocs"] = task_service.get_all_spocs()
        else:
            masters["spocs"] = []

        current_app.logger.info(
            "TASK UPDATE MASTERS: SPOCs loaded"
        )

        # -------------------------------------------------
        # 5. RETURN SUCCESS RESPONSE
        # -------------------------------------------------

        current_app.logger.info(
            "TASK UPDATE MASTERS: All master data loaded successfully"
        )

        return success_response(
            masters,
            "Task Update master data loaded successfully."
        )

    except Exception as error:

        current_app.logger.exception(
            "TASK UPDATE MASTERS ERROR: %s",
            str(error)
        )

        return error_response(
            "Unable to load Task Update master data. "
            "Check Flask terminal for the exact error.",
            500
        )
