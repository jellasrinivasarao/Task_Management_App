import logging
import os
import mimetypes

from datetime import date, datetime
from decimal import Decimal

from flask import (
    Blueprint,
    render_template,
    request,
    jsonify,
    session,
    current_app,
    send_file
)

from backend.common.permission_helpers import (
    require_page_permission,
    has_page_permission
)

from backend.brd_updates import brd_updates_service
from backend.brd import brd_service


logger = logging.getLogger(__name__)


# ============================================================
# BLUEPRINT
# ============================================================

brd_updates_bp = Blueprint(
    "brd_updates",
    __name__
)


# ============================================================
# COMMON HELPERS
# ============================================================

def _current_user_id():
    return session.get("user_id")


def _serialize(value):
    """
    Convert MySQL values into JSON-compatible values.
    """

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, Decimal):
        return float(value)

    if isinstance(value, dict):
        return {
            key: _serialize(item)
            for key, item in value.items()
        }

    if isinstance(value, (list, tuple)):
        return [
            _serialize(item)
            for item in value
        ]

    return value


def _success(data=None, message=None, status=200):

    response = {
        "success": True
    }

    if data is not None:
        response["data"] = _serialize(data)

    if message:
        response["message"] = message

    return jsonify(response), status


def _error(message, status=400):

    return jsonify({
        "success": False,
        "message": message
    }), status


def _get_request_data():
    """
    Supports JSON and multipart form requests.
    """

    if request.is_json:

        data = request.get_json(silent=True)

        if isinstance(data, dict):
            return data

        return {}

    return request.form.to_dict()


def _validate_date(value):
    """
    Validate YYYY-MM-DD date format.
    Returns a Python date or None.
    """

    if not value:
        return None

    try:

        return datetime.strptime(
            value,
            "%Y-%m-%d"
        ).date()

    except (TypeError, ValueError):

        return None


def _get_upload_root():

    upload_root = current_app.config.get(
        "BRD_UPLOAD_FOLDER"
    )

    if not upload_root:

        upload_root = os.path.join(
            current_app.root_path,
            "uploads",
            "brd_documents"
        )

    return os.path.abspath(upload_root)


def _resolve_document_path(file_path):
    """
    Resolve document paths stored by either module.

    Main BRD Management may store:
        uploads/brd_documents/<brd_id>/<filename>

    BRD Work Update stores:
        <brd_id>/updates/<update_id>/<filename>

    Both are resolved against the shared upload directory.

    Prevent directory traversal and access outside the
    configured document storage directory.
    """

    if not file_path:

        raise ValueError(
            "Document file path is missing."
        )

    upload_root = os.path.realpath(
        _get_upload_root()
    )

    relative_path = str(file_path).replace(
        "\\",
        "/"
    ).strip()

    # Absolute paths are not accepted from database values.
    if os.path.isabs(relative_path):

        raise ValueError(
            "Invalid document path."
        )

    # Support legacy Main BRD file paths.
    legacy_prefix = "uploads/brd_documents/"

    if relative_path.startswith(legacy_prefix):

        relative_path = relative_path[
            len(legacy_prefix):
        ]

    relative_path = os.path.normpath(
        relative_path
    )

    if relative_path in ("", ".", ".."):

        raise ValueError(
            "Invalid document path."
        )

    if relative_path.startswith(".."):

        raise ValueError(
            "Invalid document path."
        )

    full_path = os.path.realpath(
        os.path.join(
            upload_root,
            relative_path
        )
    )

    try:

        if os.path.commonpath(
            [upload_root, full_path]
        ) != upload_root:

            raise ValueError(
                "Invalid document storage location."
            )

    except ValueError:

        raise ValueError(
            "Invalid document storage location."
        )

    return full_path


def _get_document_mimetype(document):
    """
    Determine MIME type using the stored file extension.

    Unknown file types are returned as binary downloads.
    """

    extension = (
        document.get("file_extension") or ""
    ).lower().strip()

    extension = extension.lstrip(".")

    if not extension:

        file_name = (
            document.get("file_name") or ""
        )

        if "." in file_name:

            extension = file_name.rsplit(
                ".",
                1
            )[1].lower()

    if not extension:

        return "application/octet-stream"

    mimetype = mimetypes.guess_type(
        "document." + extension
    )[0]

    return mimetype or "application/octet-stream"


def _is_safe_inline_document(mimetype, extension):
    """
    Only allow PDF and common raster images to open inline.

    Other formats, including SVG, HTML, JavaScript,
    Office documents, archives and unknown file types,
    are downloaded instead.
    """

    extension = (
        extension or ""
    ).lower().strip().lstrip(".")

    allowed_inline_extensions = {
        "pdf",
        "jpg",
        "jpeg",
        "png",
        "gif",
        "bmp",
        "webp",
        "avif"
    }

    if extension not in allowed_inline_extensions:
        return False

    if mimetype == "application/pdf":
        return True

    return mimetype in {
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/bmp",
        "image/webp",
        "image/avif"
    }


# ============================================================
# 1. BRD UPDATES PAGE
# URL: /brd-updates
# Permission: BRD_UPDATES / can_view
# ============================================================

@brd_updates_bp.route(
    "/brd-updates",
    methods=["GET"],
    strict_slashes=False
)
@require_page_permission("BRD_UPDATES", "can_view")
def brd_updates_page():

    return render_template(
        "brd_updates/brd_updates.html",
        page_title="BRD Updates"
    )


# ============================================================
# 2. MASTER DATA
# URL: GET /api/brd-updates/masters
# Permission: BRD_UPDATES / can_view
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/masters",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def get_brd_update_masters():

    try:

        user_id = _current_user_id()

        masters = brd_updates_service.get_brd_update_masters(
            user_id
        )

        masters["permissions"] = {
            "canView": has_page_permission(
                "BRD_UPDATES",
                "can_view"
            ),

            "canAdd": has_page_permission(
                "BRD_UPDATES",
                "can_add"
            ),

            "canEdit": has_page_permission(
                "BRD_UPDATES",
                "can_edit"
            ),

            "canDelete": has_page_permission(
                "BRD_UPDATES",
                "can_delete"
            )
        }

        return _success(masters)

    except Exception:

        logger.exception(
            "Error loading BRD Update master data"
        )

        return _error(
            "Unable to load BRD Update master data.",
            500
        )


# ============================================================
# 3. BRD UPDATE LIST
# URL: POST /api/brd-updates/list
# Permission: BRD_UPDATES / can_view
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/list",
    methods=["POST"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def get_brd_update_list():

    try:

        data = _get_request_data()

        user_id = _current_user_id()

        page = data.get("page", 1)
        page_size = data.get("page_size", 10)

        try:

            page = max(1, int(page))
            page_size = max(1, min(100, int(page_size)))

        except (TypeError, ValueError):

            return _error(
                "Invalid pagination values."
            )

        from_date = data.get("from_date") or None
        to_date = data.get("to_date") or None

        if from_date and to_date and from_date > to_date:

            return _error(
                "From Date cannot be later than To Date."
            )

        result = brd_updates_service.get_brd_update_list(
            user_id=user_id,
            search=data.get("search"),
            status_id=data.get("status_id"),
            spoc_id=data.get("spoc_id"),
            from_date=from_date,
            to_date=to_date,
            page=page,
            page_size=page_size
        )

        result["permissions"] = {
            "canView": has_page_permission(
                "BRD_UPDATES",
                "can_view"
            ),

            "canAdd": has_page_permission(
                "BRD_UPDATES",
                "can_add"
            ),

            "canEdit": has_page_permission(
                "BRD_UPDATES",
                "can_edit"
            ),

            "canDelete": has_page_permission(
                "BRD_UPDATES",
                "can_delete"
            )
        }

        return _success(result)

    except Exception:

        logger.exception(
            "Error loading BRD Update list"
        )

        return _error(
            "Unable to load BRD records.",
            500
        )


# ============================================================
# 4. BRD UPDATE HISTORY
# URL: GET /api/brd-updates/history/<brd_id>
# Permission: BRD_UPDATES / can_view
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/history/<int:brd_id>",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def get_brd_update_history(brd_id):

    try:

        user_id = _current_user_id()

        result = brd_updates_service.get_brd_update_history(
            brd_id,
            user_id
        )

        return _success(result)

    except Exception:

        logger.exception(
            "Error loading BRD update history. BRD ID: %s",
            brd_id
        )

        return _error(
            "Unable to load BRD update history.",
            500
        )


# ============================================================
# 5. SINGLE UPDATE DETAILS
# URL: GET /api/brd-updates/details/<update_id>
# Permission: BRD_UPDATES / can_view
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/details/<int:update_id>",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def get_brd_update_details(update_id):

    try:

        user_id = _current_user_id()

        result = brd_updates_service.get_brd_update_details(
            update_id,
            user_id
        )

        return _success(result)

    except ValueError as exc:

        return _error(
            str(exc),
            404
        )

    except Exception:

        logger.exception(
            "Error loading BRD update details. Update ID: %s",
            update_id
        )

        return _error(
            "Unable to load update details.",
            500
        )


# ============================================================
# 6. UPDATE FORM DATA
# URL:
# GET /api/brd-updates/brd/<brd_id>/form-data
# Permission: BRD_UPDATES / can_add
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/brd/<int:brd_id>/form-data",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_add")
def get_brd_update_form_data(brd_id):

    try:

        user_id = _current_user_id()

        assignment_id = request.args.get(
            "assignment_id"
        )

        if not assignment_id:

            return _error(
                "Assignment ID is required."
            )

        result = brd_updates_service.get_brd_update_form_data(
            brd_id=brd_id,
            assignment_id=assignment_id,
            user_id=user_id
        )

        return _success(result)

    except ValueError as exc:

        return _error(
            str(exc),
            400
        )

    except Exception:

        logger.exception(
            "Error loading BRD update form data. BRD ID: %s",
            brd_id
        )

        return _error(
            "Unable to load BRD update form data.",
            500
        )


# ============================================================
# 7. SAVE BRD UPDATE
# URL: POST /api/brd-updates/save
# Permission: BRD_UPDATES / can_add
# Content-Type: multipart/form-data
#
# Fields:
# brd_id
# assignment_id
# development_target_date
# uat_target_date
# status_id (optional)
# remarks (optional)
# files (multiple)
#
# ALL FILE TYPES ARE ACCEPTED BY THIS ROUTE.
# File size and file validation are handled by the service.
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/save",
    methods=["POST"]
)
@require_page_permission("BRD_UPDATES", "can_add")
def save_brd_update():

    try:

        data = request.form.to_dict()

        # Multiple uploaded files.
        # No extension filtering is performed in this route.
        files = request.files.getlist("files")

        user_id = _current_user_id()

        if not user_id:

            return _error(
                "User session expired. Please log in again.",
                401
            )

        brd_id = data.get("brd_id")
        assignment_id = data.get("assignment_id")

        development_target_date = data.get(
            "development_target_date"
        )

        uat_target_date = data.get(
            "uat_target_date"
        )

        # ----------------------------------------------------
        # REQUIRED FIELD VALIDATION
        # ----------------------------------------------------

        if not brd_id or not assignment_id:

            return _error(
                "Invalid BRD or assignment information."
            )

        try:

            brd_id = int(brd_id)
            assignment_id = int(assignment_id)

            if brd_id <= 0 or assignment_id <= 0:
                raise ValueError()

        except (TypeError, ValueError):

            return _error(
                "Invalid BRD or assignment ID."
            )

        # ----------------------------------------------------
        # DATE VALIDATION
        # ----------------------------------------------------

        development_date = _validate_date(
            development_target_date
        )

        uat_date = _validate_date(
            uat_target_date
        )

        if not development_date:

            return _error(
                "Development Target Date is required and must be valid."
            )

        if not uat_date:

            return _error(
                "UAT Target Date is required and must be valid."
            )

        if uat_date < development_date:

            return _error(
                "UAT Target Date cannot be earlier than Development Target Date."
            )

        # ----------------------------------------------------
        # OPTIONAL BRD STATUS
        # ----------------------------------------------------

        status_id = data.get("status_id") or None

        if status_id is not None:

            try:

                status_id = int(status_id)

                if status_id <= 0:
                    raise ValueError()

            except (TypeError, ValueError):

                return _error(
                    "Invalid BRD status."
                )

        # ----------------------------------------------------
        # BUILD SERVICE PAYLOAD
        # ----------------------------------------------------

        payload = {
            "brd_id": brd_id,
            "assignment_id": assignment_id,
            "development_target_date": development_date,
            "uat_target_date": uat_date,
            "status_id": status_id,
            "remarks": (
                data.get("remarks") or ""
            ).strip(),
            "files": files
        }

        # ----------------------------------------------------
        # SAVE
        # ----------------------------------------------------

        result = brd_updates_service.save_brd_update(
            payload=payload,
            user_id=user_id
        )

        return _success(
            result,
            message="BRD update saved successfully.",
            status=201
        )

    except ValueError as exc:

        return _error(
            str(exc),
            400
        )

    except Exception:

        logger.exception(
            "Error saving BRD update"
        )

        return _error(
            "Unable to save BRD update.",
            500
        )


# ============================================================
# 8. SHARED BRD DOCUMENT LIST
# URL: GET /api/brd-updates/documents/<brd_id>
# Permission: BRD_UPDATES / can_view
#
# Returns all active BRD documents from both modules.
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/documents/<int:brd_id>",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def get_brd_update_documents(brd_id):

    try:

        user_id = _current_user_id()

        if not user_id:

            return _error(
                "User session expired. Please log in again.",
                401
            )

        documents = brd_service.get_brd_documents(
            brd_id,
            user_id
        )

        return _success({
            "brd_id": brd_id,
            "documents": documents or []
        })

    except ValueError as exc:

        return _error(
            str(exc),
            404
        )

    except Exception:

        logger.exception(
            "Error retrieving shared BRD documents. BRD ID: %s",
            brd_id
        )

        return _error(
            "Unable to retrieve BRD documents.",
            500
        )


# ============================================================
# 9. VIEW / DOWNLOAD SHARED BRD DOCUMENT
#
# URL:
# GET /api/brd-updates/documents/<brd_id>/<document_id>/view
#
# Permission:
# BRD_UPDATES / can_view
#
# Supports documents uploaded through:
# - Main BRD Management
# - BRD Work Update
#
# PDF and safe raster images: inline.
# Other file types: downloaded as attachments.
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/documents/<int:brd_id>/<int:document_id>/view",
    methods=["GET"]
)
@require_page_permission("BRD_UPDATES", "can_view")
def view_brd_update_document(brd_id, document_id):

    try:

        user_id = _current_user_id()

        if not user_id:

            return _error(
                "User session expired. Please log in again.",
                401
            )

        # ----------------------------------------------------
        # Retrieve document through shared document service
        # ----------------------------------------------------

        document = brd_updates_service.get_brd_update_attachment(
            document_id,
            user_id
        )

        if not document:

            return _error(
                "Document not found.",
                404
            )

        # ----------------------------------------------------
        # Ensure document belongs to requested BRD
        # ----------------------------------------------------

        try:

            document_brd_id = int(
                document.get("brd_id", 0)
            )

        except (TypeError, ValueError):

            document_brd_id = 0

        if document_brd_id != brd_id:

            return _error(
                "Document does not belong to this BRD.",
                404
            )

        # ----------------------------------------------------
        # Resolve file path safely
        # ----------------------------------------------------

        file_path = _resolve_document_path(
            document.get("file_path")
        )

        if not os.path.isfile(file_path):

            logger.warning(
                "BRD document file missing. Document ID: %s",
                document_id
            )

            return _error(
                "Document file is missing from storage.",
                404
            )

        # ----------------------------------------------------
        # Determine MIME type
        # ----------------------------------------------------

        mimetype = _get_document_mimetype(
            document
        )

        extension = (
            document.get("file_extension") or ""
        ).lower().strip().lstrip(".")

        inline_allowed = _is_safe_inline_document(
            mimetype,
            extension
        )

        # ----------------------------------------------------
        # Determine display filename
        # ----------------------------------------------------

        display_name = (
            document.get("document_name")
            or document.get("file_name")
            or "document"
        )

        # ----------------------------------------------------
        # Send file
        # ----------------------------------------------------

        response = send_file(
            file_path,
            mimetype=mimetype,
            as_attachment=not inline_allowed,
            download_name=display_name
        )

        response.headers["X-Content-Type-Options"] = "nosniff"

        if inline_allowed:
            response.headers["Content-Disposition"] = (
                "inline; filename*=UTF-8''{}".format(
                    __import__("urllib.parse", fromlist=["quote"]).quote(display_name)
                )
            )

        return response

    except ValueError as exc:

        return _error(
            str(exc),
            404
        )

    except Exception:

        logger.exception(
            "Error viewing BRD document. "
            "BRD ID: %s, Document ID: %s",
            brd_id,
            document_id
        )

        return _error(
            "Unable to open BRD document.",
            500
        )


# ============================================================
# 10. REMOVE SHARED BRD DOCUMENT
#
# URL:
# POST /api/brd-updates/documents/<document_id>/remove
#
# Permission:
# BRD_UPDATES / can_delete
#
# Uses:
# sp_deactivate_brd_document
#
# Removal is shared:
# Once deactivated, the document disappears from both modules.
# Physical file is retained.
# ============================================================

@brd_updates_bp.route(
    "/api/brd-updates/documents/<int:document_id>/remove",
    methods=["POST"]
)
@require_page_permission("BRD_UPDATES", "can_delete")
def remove_brd_update_document(document_id):

    try:

        user_id = _current_user_id()

        if not user_id:

            return _error(
                "User session expired. Please log in again.",
                401
            )

        data = _get_request_data()

        remarks = (
            data.get("remarks") or ""
        ).strip()

        # ----------------------------------------------------
        # Deactivate shared document
        # ----------------------------------------------------

        result = brd_service.deactivate_brd_document(
            document_id,
            remarks or None,
            user_id
        )

        return _success(
            result,
            message="Document removed successfully."
        )

    except ValueError as exc:

        return _error(
            str(exc),
            400
        )

    except Exception:

        logger.exception(
            "Error removing shared BRD document. "
            "Document ID: %s",
            document_id
        )

        return _error(
            "Unable to remove BRD document.",
            500
        )
