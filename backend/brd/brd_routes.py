
import os
import logging

from flask import (
    Blueprint,
    render_template,
    request,
    jsonify,
    session,
    current_app,
    send_from_directory
)

from werkzeug.utils import secure_filename

from backend.common.permission_helpers import (
    require_page_permission,
    has_page_permission
)

from backend.brd import brd_service
from backend.tasks import task_service


logger = logging.getLogger(__name__)

brd_bp = Blueprint("brd", __name__)


# =========================================================
# CONFIGURATION
# =========================================================

ALLOWED_DOCUMENT_EXTENSIONS = {
    # PDF documents
    "pdf",

    # Microsoft Word
    "doc",
    "docx",

    # Microsoft Excel
    "xls",
    "xlsx",
    "xlsm",
    "xlsb",
    "csv",

    # Microsoft PowerPoint
    "ppt",
    "pptx",
    "pptm",

    # Email files
    "msg",
    "eml",

    # Text and data files
    "txt",
    "rtf",
    "log",
    "json",
    "xml",
    "md",

    # Image files
    "jpg",
    "jpeg",
    "png",
    "gif",
    "bmp",
    "tif",
    "tiff",
    "webp",
    "svg",
    "heic",
    "ico",

    # Compressed files
    "zip",
    "7z",
    "rar",
    "tar",
    "gz",

    # Audio and video files
    "mp3",
    "wav",
    "mp4",
    "avi",
    "mov"
}

MAX_DOCUMENT_SIZE = 20 * 1024 * 1024


# =========================================================
# COMMON RESPONSE HELPERS
# =========================================================

def success_response(message, data=None, status=200):

    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def error_response(message, status=400):

    return jsonify({
        "success": False,
        "message": message
    }), status


def get_logged_in_user_id():

    return session.get("user_id")


def get_json_data():

    return request.get_json(silent=True) or {}


def handle_exception(message):

    logger.exception(message)

    return error_response(message, 500)


# =========================================================
# DOCUMENT UPLOAD FOLDER
# =========================================================

def get_upload_folder():

    folder = current_app.config.get("BRD_UPLOAD_FOLDER")

    if not folder:

        folder = os.path.join(
            current_app.root_path,
            "uploads",
            "brd_documents"
        )

    os.makedirs(folder, exist_ok=True)

    return folder


# =========================================================
# DOCUMENT VALIDATION
# =========================================================

def validate_document(file):

    if not file or not file.filename:
        raise ValueError("Invalid document.")

    original_name = file.filename.strip()

    if not original_name:
        raise ValueError("Invalid document filename.")

    safe_name = secure_filename(original_name)

    if not safe_name or "." not in safe_name:

        raise ValueError(
            "Invalid document filename: {}".format(original_name)
        )

    extension = safe_name.rsplit(".", 1)[-1].lower()

    if extension not in ALLOWED_DOCUMENT_EXTENSIONS:

        raise ValueError(
            "Unsupported file format: {}".format(original_name)
        )

    file.stream.seek(0, os.SEEK_END)

    file_size = file.stream.tell()

    file.stream.seek(0)

    if file_size <= 0:

        raise ValueError(
            "The selected file is empty: {}".format(original_name)
        )

    if file_size > MAX_DOCUMENT_SIZE:

        raise ValueError(
            "File exceeds 20 MB: {}".format(original_name)
        )

    return original_name, extension, file_size


def cleanup_uploaded_files(saved_files):

    for path in saved_files:

        try:

            if os.path.exists(path):
                os.remove(path)

        except OSError:

            logger.exception(
                "Unable to remove uploaded file: %s",
                path
            )


# =========================================================
# INPUT VALIDATION HELPERS
# =========================================================

def validate_positive_integer(value, field_name):

    try:

        number = int(value)

    except (TypeError, ValueError):

        raise ValueError(
            "{} must be a valid integer.".format(field_name)
        )

    if number <= 0:

        raise ValueError(
            "{} must be greater than zero.".format(field_name)
        )

    return number


# =========================================================
# REQUIRED SPOC VALIDATION
# Used during BRD creation
# =========================================================

def validate_spoc_ids(spoc_ids):

    if isinstance(spoc_ids, list):

        if not spoc_ids:

            raise ValueError(
                "At least one SPOC must be selected."
            )

        converted_ids = []

        for spoc_id in spoc_ids:

            converted_ids.append(
                str(
                    validate_positive_integer(
                        spoc_id,
                        "SPOC ID"
                    )
                )
            )

        if len(converted_ids) != len(set(converted_ids)):

            raise ValueError(
                "Duplicate SPOC selection is not allowed."
            )

        return ",".join(converted_ids)

    if isinstance(spoc_ids, str):

        spoc_ids = spoc_ids.strip()

        if not spoc_ids:

            raise ValueError(
                "At least one SPOC must be selected."
            )

        converted_ids = []

        for spoc_id in spoc_ids.split(","):

            converted_ids.append(
                str(
                    validate_positive_integer(
                        spoc_id.strip(),
                        "SPOC ID"
                    )
                )
            )

        if len(converted_ids) != len(set(converted_ids)):

            raise ValueError(
                "Duplicate SPOC selection is not allowed."
            )

        return ",".join(converted_ids)

    raise ValueError("Invalid SPOC selection.")


# =========================================================
# OPTIONAL SPOC VALIDATION
# Used during BRD update
# =========================================================

def parse_optional_spoc_ids(spoc_ids):

    # Explicit None means no usable selection was supplied.
    # The route distinguishes an omitted field separately.
    if spoc_ids is None:
        return None

    # Empty string means remove all active assignments.
    if spoc_ids == "":
        return []

    # Convert comma-separated values into a list.
    if isinstance(spoc_ids, str):

        spoc_ids = [
            item.strip()
            for item in spoc_ids.split(",")
            if item.strip()
        ]

    if not isinstance(spoc_ids, list):

        raise ValueError(
            "Invalid SPOC selection."
        )

    converted_ids = []

    for spoc_id in spoc_ids:

        converted_ids.append(
            validate_positive_integer(
                spoc_id,
                "SPOC ID"
            )
        )

    if len(converted_ids) != len(set(converted_ids)):

        raise ValueError(
            "Duplicate SPOC selection is not allowed."
        )

    return converted_ids


# =========================================================
# BRD MASTER DATA - PRIORITIES
# =========================================================

@brd_bp.route("/api/brd/priorities", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_priorities():

    try:

        data = task_service.get_priorities()

        return success_response(
            "BRD priorities retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD priorities."
        )


# =========================================================
# BRD MASTER DATA - SPOCS
# =========================================================

@brd_bp.route("/api/brd/spocs", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_spocs():

    try:

        data = task_service.get_all_spocs()

        return success_response(
            "BRD SPOCs retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD SPOCs."
        )


# =========================================================
# BRD MASTER DATA - STATES
# =========================================================

@brd_bp.route("/api/brd/states", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_states():

    try:

        data = brd_service.get_brd_states()

        return success_response(
            "BRD states retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD states."
        )


# =========================================================
# BRD MASTER DATA - PROJECTS
# =========================================================

@brd_bp.route("/api/brd/projects", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_projects():

    try:

        data = brd_service.get_brd_projects()

        return success_response(
            "BRD projects retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD projects."
        )


# =========================================================
# BRD MASTER DATA - STATUSES
# =========================================================

@brd_bp.route("/api/brd/statuses", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_statuses():

    try:

        data = brd_service.get_brd_statuses()

        return success_response(
            "BRD statuses retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD statuses."
        )


# =========================================================
# BRD MAIN PAGE - ROLE BASED PERMISSIONS
# =========================================================

@brd_bp.route("/brd", methods=["GET"])
@require_page_permission("BRD", "can_view")
def brd_page():

    permissions = {

        "canView": has_page_permission("BRD", "can_view"),

        "canAdd": has_page_permission("BRD", "can_add"),

        "canEdit": has_page_permission("BRD", "can_edit"),

        "canDelete": has_page_permission("BRD", "can_delete"),

        "canApprove": has_page_permission("BRD", "can_approve"),

        "canUpload": has_page_permission("BRD", "can_upload"),

        "canDownload": has_page_permission("BRD", "can_download")

    }

    return render_template(
        "brd/brd.html",
        page_title="BRD Management",
        permissions=permissions
    )


# =========================================================
# BRD LIST
# =========================================================

@brd_bp.route("/api/brd/list", methods=["GET"])
@require_page_permission("BRD", "can_view")
def get_brd_list():

    try:

        data = brd_service.get_brd_list(
            get_logged_in_user_id()
        )

        return success_response(
            "BRD list retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD list."
        )


# =========================================================
# BRD FILTER
# =========================================================

@brd_bp.route("/api/brd/filter", methods=["GET"])
@require_page_permission("BRD", "can_view")
def filter_brd_list():

    try:

        data = brd_service.filter_brd_list(
            user_id=get_logged_in_user_id(),
            search=request.args.get("search"),
            priority_id=request.args.get("priority_id"),
            status_id=request.args.get("status_id"),
            spoc_id=request.args.get("spoc_id"),
            state_id=request.args.get("state_id")
        )

        return success_response(
            "BRD records filtered successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to filter BRD records."
        )


# =========================================================
# BRD DETAILS
# =========================================================

@brd_bp.route(
    "/api/brd/details/<int:brd_id>",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_details(brd_id):

    try:

        data = brd_service.get_brd_details(
            brd_id,
            get_logged_in_user_id()
        )

        if not data:

            return error_response(
                "BRD details not found or access denied.",
                404
            )

        return success_response(
            "BRD details retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD details."
        )


# =========================================================
# CREATE BRD
# =========================================================

@brd_bp.route("/api/brd/create", methods=["POST"])
@require_page_permission("BRD", "can_add")
def create_brd():

    try:

        data = get_json_data()

        user_id = get_logged_in_user_id()

        if not user_id:

            return error_response(
                "Logged-in user information not found.",
                401
            )

        brd_title = (
            data.get("brd_title") or ""
        ).strip()

        if not brd_title:

            return error_response(
                "BRD title is required."
            )

        state_id = validate_positive_integer(
            data.get("state_id"),
            "State"
        )

        project_id = validate_positive_integer(
            data.get("project_id"),
            "Project"
        )

        # SPOC selection is optional during BRD creation.
        spoc_ids = data.get("spoc_ids")

        if spoc_ids:

            spoc_ids = validate_spoc_ids(spoc_ids)

        else:

            spoc_ids = ""

        result = brd_service.create_brd(
            brd_title=brd_title,
            brd_description=data.get("brd_description"),
            requirement_details=data.get("requirement_details"),
            priority_id=data.get("priority_id"),
            spoc_ids=spoc_ids,
            remarks=data.get("remarks"),
            state_id=state_id,
            project_id=project_id,
            user_id=int(user_id)
        )

        return success_response(
            "BRD created successfully.",
            result,
            201
        )

    except ValueError as error:

        return error_response(str(error))

    except Exception:

        return handle_exception(
            "Unable to create BRD."
        )


# =========================================================
# UPDATE BRD
# Updates BRD details and SPOC assignments
# =========================================================

@brd_bp.route(
    "/api/brd/update/<int:brd_id>",
    methods=["PUT"]
)
@require_page_permission("BRD", "can_edit")
def update_brd_details(brd_id):

    try:

        data = get_json_data()

        user_id = get_logged_in_user_id()

        if not user_id:

            return error_response(
                "Logged-in user information not found.",
                401
            )

        brd_title = (
            data.get("brd_title") or ""
        ).strip()

        if not brd_title:

            return error_response(
                "BRD title is required."
            )

        state_id = validate_positive_integer(
            data.get("state_id"),
            "State"
        )

        project_id = validate_positive_integer(
            data.get("project_id"),
            "Project"
        )

        # -------------------------------------------------
        # SPOC SELECTION
        #
        # spoc_ids present with values:
        #     Reconcile selected SPOC assignments.
        #
        # spoc_ids present as []:
        #     Remove all active assignments.
        #
        # spoc_ids absent:
        #     Preserve existing assignments.
        # -------------------------------------------------

        if "spoc_ids" in data:

            spoc_ids = parse_optional_spoc_ids(
                data.get("spoc_ids")
            )

        else:

            spoc_ids = None

        # -------------------------------------------------
        # UPDATE BRD DETAILS AND SPOC ASSIGNMENTS
        # -------------------------------------------------

        result = brd_service.update_brd_with_spocs(
            brd_id=brd_id,
            brd_title=brd_title,
            brd_description=data.get("brd_description"),
            requirement_details=data.get("requirement_details"),
            priority_id=data.get("priority_id"),
            state_id=state_id,
            project_id=project_id,
            spoc_ids=spoc_ids,
            remarks=data.get("remarks"),
            user_id=int(user_id)
        )

        return success_response(
            "BRD details and SPOC assignments updated successfully.",
            result
        )

    except ValueError as error:

        return error_response(
            str(error)
        )

    except Exception:

        return handle_exception(
            "Unable to update BRD details and SPOC assignments."
        )


# =========================================================
# DEACTIVATE BRD
# =========================================================

@brd_bp.route(
    "/api/brd/deactivate/<int:brd_id>",
    methods=["POST"]
)
@require_page_permission("BRD", "can_delete")
def deactivate_brd(brd_id):

    try:

        data = get_json_data()

        result = brd_service.deactivate_brd(
            brd_id=brd_id,
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "BRD deactivated successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to deactivate BRD."
        )


# =========================================================
# MAIN BRD STATUS
# =========================================================

@brd_bp.route(
    "/api/brd/status/<int:brd_id>",
    methods=["PUT"]
)
@require_page_permission("BRD", "can_edit")
def update_brd_main_status(brd_id):

    try:

        data = get_json_data()

        status_id = data.get("status_id")

        if not status_id:

            return error_response(
                "BRD status is required."
            )

        result = brd_service.update_brd_main_status(
            brd_id=brd_id,
            status_id=status_id,
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "BRD status updated successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to update BRD status."
        )


# =========================================================
# BRD ASSIGNMENTS - LIST
# =========================================================

@brd_bp.route(
    "/api/brd/<int:brd_id>/assignments",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_assignments(brd_id):

    try:

        data = brd_service.get_brd_assignments(
            brd_id,
            get_logged_in_user_id()
        )

        return success_response(
            "BRD assignments retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD assignments."
        )


# =========================================================
# BRD ASSIGNMENTS - ADD
# =========================================================

@brd_bp.route(
    "/api/brd/<int:brd_id>/assignments",
    methods=["POST"]
)
@require_page_permission("BRD", "can_add")
def add_brd_assignment(brd_id):

    try:

        data = get_json_data()

        spoc_id = validate_positive_integer(
            data.get("spoc_id"),
            "SPOC"
        )

        result = brd_service.add_brd_assignment(
            brd_id=brd_id,
            spoc_id=spoc_id,
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "SPOC assigned successfully.",
            result,
            201
        )

    except ValueError as error:

        return error_response(str(error))

    except Exception:

        return handle_exception(
            "Unable to assign SPOC."
        )


# =========================================================
# BRD ASSIGNMENTS - UPDATE
# =========================================================

@brd_bp.route(
    "/api/brd/assignments/<int:assignment_id>",
    methods=["PUT"]
)
@require_page_permission("BRD", "can_edit")
def update_brd_assignment(assignment_id):

    try:

        data = get_json_data()

        if data.get("status_id") is None:

            return error_response(
                "Assignment status is required."
            )

        result = brd_service.update_brd_assignment(
            assignment_id=assignment_id,
            status_id=data.get("status_id"),
            progress_percentage=data.get(
                "progress_percentage", 0
            ),
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "Assignment updated successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to update assignment."
        )


# =========================================================
# BRD ASSIGNMENTS - DEACTIVATE
# =========================================================

@brd_bp.route(
    "/api/brd/assignments/<int:assignment_id>/deactivate",
    methods=["POST"]
)
@require_page_permission("BRD", "can_delete")
def deactivate_brd_assignment(assignment_id):

    try:

        data = get_json_data()

        result = brd_service.deactivate_brd_assignment(
            assignment_id,
            data.get("remarks"),
            get_logged_in_user_id()
        )

        return success_response(
            "Assignment deactivated successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to deactivate assignment."
        )


# =========================================================
# BRD ASSIGNMENT HISTORY
# =========================================================

@brd_bp.route(
    "/api/brd/assignments/<int:assignment_id>/history",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_assignment_history(assignment_id):

    try:

        data = brd_service.get_brd_assignment_history(
            assignment_id,
            get_logged_in_user_id()
        )

        return success_response(
            "Assignment history retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve assignment history."
        )


# =========================================================
# BRD DAILY UPDATES - LIST
# =========================================================

@brd_bp.route(
    "/api/brd/<int:brd_id>/daily-updates",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_daily_updates(brd_id):

    try:

        data = brd_service.get_brd_daily_updates(
            brd_id,
            get_logged_in_user_id()
        )

        return success_response(
            "BRD daily updates retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve daily updates."
        )


# =========================================================
# BRD DAILY UPDATES - SUBMIT
# =========================================================

@brd_bp.route(
    "/api/brd/daily-updates",
    methods=["POST"]
)
@require_page_permission("BRD_UPDATES", "can_add")
def submit_brd_daily_update():

    try:

        data = get_json_data()

        required_fields = [
            "assignment_id",
            "status_id",
            "progress_percent"
        ]

        for field in required_fields:

            if data.get(field) is None:

                return error_response(
                    "{} is required.".format(field)
                )

        progress = int(data.get("progress_percent"))

        if progress < 0 or progress > 100:

            return error_response(
                "Progress must be between 0 and 100."
            )

        result = brd_service.submit_brd_daily_update(
            assignment_id=data.get("assignment_id"),
            status_id=data.get("status_id"),
            progress_percent=progress,
            work_completed=data.get("work_completed"),
            pending_activities=data.get("pending_activities"),
            next_action=data.get("next_action"),
            expected_completion_date=data.get(
                "expected_completion_date"
            ),
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "Daily update submitted successfully.",
            result,
            201
        )

    except ValueError as error:

        return error_response(str(error))

    except Exception:

        return handle_exception(
            "Unable to submit daily update."
        )


# =========================================================
# BRD DOCUMENT LIST
# =========================================================

@brd_bp.route(
    "/api/brd/documents/<int:brd_id>",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_documents(brd_id):

    try:

        data = brd_service.get_brd_documents(
            brd_id,
            get_logged_in_user_id()
        )

        return success_response(
            "BRD documents retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD documents."
        )


# =========================================================
# VIEW / OPEN BRD DOCUMENT
# =========================================================

@brd_bp.route(
    "/api/brd/documents/<int:brd_id>/<int:document_id>/view",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def view_brd_document(brd_id, document_id):

    try:

        documents = brd_service.get_brd_documents(
            brd_id,
            get_logged_in_user_id()
        )

        if not documents:

            return error_response(
                "No documents found for this BRD.",
                404
            )

        document = None

        for item in documents:

            if int(item.get("document_id", 0)) == document_id:

                document = item
                break

        if not document:

            return error_response(
                "Document not found or access denied.",
                404
            )

        relative_path = document.get("file_path")

        if not relative_path:

            return error_response(
                "Document path is unavailable.",
                404
            )

        relative_path = relative_path.replace("\\", "/")

        if os.path.isabs(relative_path):

            return error_response(
                "Invalid document path.",
                400
            )

        upload_root = os.path.realpath(
            get_upload_folder()
        )

        full_path = os.path.realpath(
            os.path.join(
                current_app.root_path,
                relative_path
            )
        )

        try:

            common_path = os.path.commonpath([
                upload_root,
                full_path
            ])

        except ValueError:

            return error_response(
                "Invalid document path.",
                400
            )

        if os.path.normcase(common_path) != os.path.normcase(upload_root):

            return error_response(
                "Invalid document path.",
                400
            )

        if not os.path.isfile(full_path):

            return error_response(
                "Document file not found on the server.",
                404
            )

        return send_from_directory(
            os.path.dirname(full_path),
            os.path.basename(full_path),
            as_attachment=False
        )

    except Exception:

        logger.exception(
            "Unable to open BRD document. BRD ID: %s, Document ID: %s",
            brd_id,
            document_id
        )

        return error_response(
            "Unable to open the document.",
            500
        )


# =========================================================
# BRD DOCUMENT UPLOAD - MULTIPLE FILES
# =========================================================

@brd_bp.route(
    "/api/brd/documents/upload",
    methods=["POST"]
)
@require_page_permission("BRD", "can_upload")
def upload_brd_documents():

    saved_files = []

    try:

        brd_id = request.form.get(
            "brd_id",
            type=int
        )

        if not brd_id or brd_id <= 0:

            return error_response(
                "Valid BRD ID is required."
            )

        files = request.files.getlist("documents")

        if not files:

            return error_response(
                "Please select at least one document."
            )

        document_type = (
            request.form.get("document_type")
            or "Requirement Document"
        ).strip()

        if not document_type:

            return error_response(
                "Document type is required."
            )

        user_id = get_logged_in_user_id()

        if not user_id:

            return error_response(
                "Logged-in user information not found.",
                401
            )

        user_id = int(user_id)

        upload_folder = os.path.join(
            get_upload_folder(),
            str(brd_id)
        )

        os.makedirs(
            upload_folder,
            exist_ok=True
        )

        uploaded_documents = []

        for file in files:

            if not file or not file.filename:
                continue

            original_name, extension, file_size = (
                validate_document(file)
            )

            safe_name = secure_filename(original_name)

            if not safe_name:

                raise ValueError(
                    "Invalid document filename: {}".format(
                        original_name
                    )
                )

            unique_name = "{}_{}.{}".format(
                os.path.splitext(safe_name)[0],
                os.urandom(8).hex(),
                extension
            )

            saved_path = os.path.join(
                upload_folder,
                unique_name
            )

            file.save(saved_path)

            saved_files.append(saved_path)

            relative_path = os.path.join(
                "uploads",
                "brd_documents",
                str(brd_id),
                unique_name
            ).replace("\\", "/")

            result = brd_service.add_brd_document(
                brd_id=brd_id,
                document_name=original_name,
                document_type=document_type,
                version_number=1,
                file_name=unique_name,
                file_path=relative_path,
                file_extension=extension,
                file_size=file_size,
                user_id=user_id
            )

            uploaded_documents.append(result)

        if not uploaded_documents:

            return error_response(
                "No valid documents were selected."
            )

        return success_response(
            "BRD documents uploaded successfully.",
            uploaded_documents,
            201
        )

    except ValueError as error:

        cleanup_uploaded_files(saved_files)

        return error_response(str(error))

    except Exception:

        cleanup_uploaded_files(saved_files)

        return handle_exception(
            "Unable to upload BRD documents."
        )


# =========================================================
# REVIEW BRD DOCUMENT
# =========================================================

@brd_bp.route(
    "/api/brd/documents/<int:document_id>/review",
    methods=["PUT"]
)
@require_page_permission("BRD", "can_approve")
def review_brd_document(document_id):

    try:

        data = get_json_data()

        review_status = data.get("review_status")

        allowed_statuses = [
            "Pending",
            "Approved",
            "Rejected",
            "Changes Requested"
        ]

        if review_status not in allowed_statuses:

            return error_response(
                "Invalid document review status."
            )

        result = brd_service.review_brd_document(
            document_id=document_id,
            review_status=review_status,
            review_remarks=data.get("review_remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "Document review saved successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to review document."
        )


# =========================================================
# DEACTIVATE BRD DOCUMENT
# =========================================================

@brd_bp.route(
    "/api/brd/documents/<int:document_id>/deactivate",
    methods=["POST"]
)
@require_page_permission("BRD", "can_delete")
def deactivate_brd_document(document_id):

    try:

        data = get_json_data()

        result = brd_service.deactivate_brd_document(
            document_id=document_id,
            remarks=data.get("remarks"),
            user_id=get_logged_in_user_id()
        )

        return success_response(
            "Document deactivated successfully.",
            result
        )

    except Exception:

        return handle_exception(
            "Unable to deactivate document."
        )


# =========================================================
# BRD STATUS HISTORY
# =========================================================

@brd_bp.route(
    "/api/brd/<int:brd_id>/status-history",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_status_history(brd_id):

    try:

        data = brd_service.get_brd_status_history(
            brd_id,
            get_logged_in_user_id()
        )

        return success_response(
            "BRD status history retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD status history."
        )


# =========================================================
# BRD REPORTS - SUMMARY
# =========================================================

@brd_bp.route(
    "/api/brd/reports/summary",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_report():

    try:

        data = brd_service.get_brd_report(
            get_logged_in_user_id()
        )

        return success_response(
            "BRD report retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD report."
        )


# =========================================================
# BRD REPORTS - SPOC
# =========================================================

@brd_bp.route(
    "/api/brd/reports/spoc",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_spoc_report():

    try:

        data = brd_service.get_brd_spoc_report(
            get_logged_in_user_id()
        )

        return success_response(
            "BRD SPOC report retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve BRD SPOC report."
        )


# =========================================================
# BRD REPORTS - OVERDUE
# =========================================================

@brd_bp.route(
    "/api/brd/reports/overdue",
    methods=["GET"]
)
@require_page_permission("BRD", "can_view")
def get_brd_overdue_report():

    try:

        data = brd_service.get_brd_overdue_report(
            get_logged_in_user_id()
        )

        return success_response(
            "BRD overdue report retrieved successfully.",
            data
        )

    except Exception:

        return handle_exception(
            "Unable to retrieve overdue BRDs."
        )
