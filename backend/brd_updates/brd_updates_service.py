
import logging
import os
import uuid

from flask import current_app
from werkzeug.utils import secure_filename

from backend.database.procedure_executor import call_procedure
from backend.database.db_connection import get_db_connection
from backend.brd import brd_service


logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024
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

    #audio files and video files can be added if needed
    "mp3",
    "wav",
    "mp4",
    "avi",
    "mov"
}


# ============================================================
# COMMON HELPERS
# ============================================================

def _get_rows(result_sets, index=0):

    if result_sets and len(result_sets) > index and result_sets[index]:
        return result_sets[index]

    return []


def _get_first_row(result_sets, index=0):

    rows = _get_rows(result_sets, index)

    if rows:
        return rows[0]

    return {}


def _to_int(value):

    if value in (None, ""):
        return None

    return int(value)


def _execute_read(procedure_name, params):

    return call_procedure(
        procedure_name,
        params,
        commit=False
    )


def _execute_write(procedure_name, params):

    return call_procedure(
        procedure_name,
        params,
        commit=True
    )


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


# ============================================================
# FILE ATTACHMENT VALIDATION
# ============================================================

def _validate_attachments(files):

    valid_files = []

    for uploaded_file in files:

        if not uploaded_file or not uploaded_file.filename:
            continue

        original_name = secure_filename(
            uploaded_file.filename.strip()
        )

        if not original_name:

            raise ValueError(
                "Invalid attachment filename."
            )

        # ----------------------------------------------------
        # FILE EXTENSION VALIDATION
        # ----------------------------------------------------

        extension = None

        if "." in original_name:

            extension = original_name.rsplit(
                ".",
                1
            )[1].lower()

        if (
            not extension
            or extension not in ALLOWED_DOCUMENT_EXTENSIONS
        ):

            raise ValueError(
                "Invalid file type for '{}'. "
                "Allowed formats: PDF, DOC, DOCX, XLS, XLSX, MSG.".format(
                    original_name
                )
            )

        # ----------------------------------------------------
        # FILE SIZE VALIDATION
        # ----------------------------------------------------

        uploaded_file.stream.seek(0, os.SEEK_END)

        file_size = uploaded_file.stream.tell()

        uploaded_file.stream.seek(0)

        if file_size <= 0:

            raise ValueError(
                "Empty attachment is not allowed: {}".format(
                    original_name
                )
            )

        if file_size > MAX_ATTACHMENT_SIZE:

            raise ValueError(
                "Attachment exceeds the 20 MB limit: {}".format(
                    original_name
                )
            )

        valid_files.append({
            "file": uploaded_file,
            "original_name": original_name[:250],
            "extension": extension,
            "file_size": file_size
        })

    return valid_files


# ============================================================
# USER ROLE
# ============================================================

def _get_user_role(user_id):

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(
            dictionary=True
        )

        cursor.execute(
            """
            SELECT
                user_id,
                role_id,
                spoc_id
            FROM users
            WHERE user_id = %s
              AND is_active = 1
            LIMIT 1
            """,
            (int(user_id),)
        )

        return cursor.fetchone()

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# ============================================================
# SHARED BRD DOCUMENTS
# ============================================================

def _get_shared_brd_documents(brd_id, user_id):

    """
    Retrieve all active documents for a BRD.

    Documents are retrieved from the shared brd_documents
    table through brd_service.

    No filtering by:
        - uploaded_by
        - update_id
        - document_type
        - role_id

    Page-level authorization is enforced by Flask routes.
    """

    documents = brd_service.get_brd_documents(
        int(brd_id),
        int(user_id)
    )

    return documents or []


# ============================================================
# 1. MASTER DATA
# Procedure: sp_get_brd_update_masters
# ============================================================

def get_brd_update_masters(user_id):

    result_sets = _execute_read(
        "sp_get_brd_update_masters",
        (int(user_id),)
    )

    return {
        "brd_statuses": _get_rows(result_sets, 0),
        "component_statuses": _get_rows(result_sets, 1),
        "delivery_components": _get_rows(result_sets, 2),
        "application_types": _get_rows(result_sets, 3),
        "timeline_phases": _get_rows(result_sets, 4),
        "timeline_statuses": _get_rows(result_sets, 5),
        "spocs": _get_rows(result_sets, 6)
    }


# ============================================================
# 2. BRD UPDATE LIST
# Procedure: sp_get_brd_update_list
# ============================================================

def get_brd_update_list(
    user_id,
    search=None,
    status_id=None,
    spoc_id=None,
    from_date=None,
    to_date=None,
    page=1,
    page_size=10
):

    result_sets = _execute_read(
        "sp_get_brd_update_list",
        (
            int(user_id),
            search or None,
            _to_int(status_id),
            _to_int(spoc_id),
            from_date or None,
            to_date or None,
            max(1, int(page)),
            max(1, int(page_size))
        )
    )

    count_row = _get_first_row(
        result_sets,
        1
    )

    total_records = count_row.get(
        "total_records",
        count_row.get("total", 0)
    )

    return {
        "records": _get_rows(result_sets, 0),
        "total_records": int(total_records or 0)
    }


# ============================================================
# 3. BRD UPDATE HISTORY
#
# Existing procedures:
# sp_get_brd_details
# sp_get_brd_daily_updates
# sp_get_brd_status_history
# ============================================================

def get_brd_update_history(brd_id, user_id):

    brd_id = int(brd_id)
    user_id = int(user_id)

    brd_result = _execute_read(
        "sp_get_brd_details",
        (
            brd_id,
            user_id
        )
    )

    brd = _get_first_row(
        brd_result,
        0
    )

    if not brd:

        raise ValueError(
            "BRD details not found."
        )

    update_result = _execute_read(
        "sp_get_brd_daily_updates",
        (
            brd_id,
            user_id
        )
    )

    history = _get_rows(
        update_result,
        0
    )

    status_result = _execute_read(
        "sp_get_brd_status_history",
        (
            brd_id,
            user_id
        )
    )

    status_history = _get_rows(
        status_result,
        0
    )

    documents = _get_shared_brd_documents(
        brd_id,
        user_id
    )

    return {
        "brd": brd,
        "history": history,
        "status_history": status_history,
        "documents": documents
    }


# ============================================================
# 4. SINGLE BRD UPDATE DETAILS
#
# attachments:
#     Attachments belonging to this particular update.
#
# documents:
#     All active documents belonging to this BRD.
# ============================================================

def get_brd_update_details(update_id, user_id):

    update_id = int(update_id)
    user_id = int(user_id)

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(
            dictionary=True
        )

        cursor.execute(
            """
            SELECT brd_id
            FROM brd_updates
            WHERE update_id = %s
            LIMIT 1
            """,
            (update_id,)
        )

        update_reference = cursor.fetchone()

        if not update_reference:

            raise ValueError(
                "BRD update not found."
            )

        brd_id = int(
            update_reference["brd_id"]
        )

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()

    # --------------------------------------------------------
    # Validate user access
    # --------------------------------------------------------

    history_result = _execute_read(
        "sp_get_brd_daily_updates",
        (
            brd_id,
            user_id
        )
    )

    history_rows = _get_rows(
        history_result,
        0
    )

    permitted = any(
        int(row.get("update_id", 0)) == update_id
        for row in history_rows
    )

    if not permitted:

        raise ValueError(
            "You do not have permission to view this update."
        )

    # --------------------------------------------------------
    # Retrieve update details and attachments
    # --------------------------------------------------------

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(
            dictionary=True
        )

        cursor.execute(
            """
            SELECT
                du.update_id,
                du.brd_id,
                du.assignment_id,
                du.spoc_id,
                sm.spoc_name,

                du.update_datetime,

                du.status_id,
                bs.status_name,

                du.progress_percent,

                du.development_target_date,
                du.uat_target_date,

                du.remarks,

                du.updated_by,
                u.full_name AS updated_by_name,

                du.saved_at

            FROM brd_updates du

            LEFT JOIN spoc_master sm
                ON sm.spoc_id = du.spoc_id

            LEFT JOIN m_brd_status bs
                ON bs.status_id = du.status_id

            LEFT JOIN users u
                ON u.user_id = du.updated_by

            WHERE du.update_id = %s
              AND du.brd_id = %s

            LIMIT 1
            """,
            (
                update_id,
                brd_id
            )
        )

        update = cursor.fetchone()

        if not update:

            raise ValueError(
                "BRD update details not found."
            )

        cursor.execute(
            """
            SELECT
                document_id,
                brd_id,
                update_id,
                document_name,
                document_type,
                version_number,
                file_name,
                file_path,
                file_extension,
                file_size,
                uploaded_by,
                uploaded_at

            FROM brd_documents

            WHERE brd_id = %s
              AND update_id = %s
              AND document_type = 'BRD_UPDATE_ATTACHMENT'
              AND is_active = 1

            ORDER BY
                uploaded_at DESC,
                document_id DESC
            """,
            (
                brd_id,
                update_id
            )
        )

        attachments = cursor.fetchall()

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()

    # --------------------------------------------------------
    # Retrieve all active BRD documents
    # --------------------------------------------------------

    documents = _get_shared_brd_documents(
        brd_id,
        user_id
    )

    return {
        "update": update,
        "components": [],
        "timeline": [],
        "attachments": attachments,
        "documents": documents
    }


# ============================================================
# 5. BRD UPDATE FORM DATA
#
# Existing procedures:
# sp_get_brd_details
# sp_get_brd_assignments
#
# BRD status permissions:
# m_brd_status_role_mapping
#
# Shared documents:
# brd_service.get_brd_documents
# ============================================================

def get_brd_update_form_data(
    brd_id,
    assignment_id,
    user_id
):

    brd_id = int(brd_id)
    assignment_id = int(assignment_id)
    user_id = int(user_id)

    # --------------------------------------------------------
    # Get BRD details and validate access
    # --------------------------------------------------------

    brd_result = _execute_read(
        "sp_get_brd_details",
        (
            brd_id,
            user_id
        )
    )

    brd = _get_first_row(
        brd_result,
        0
    )

    if not brd:

        raise ValueError(
            "BRD details not found."
        )

    # --------------------------------------------------------
    # Get existing assignments
    # --------------------------------------------------------

    assignment_result = _execute_read(
        "sp_get_brd_assignments",
        (
            brd_id,
            user_id
        )
    )

    assignments = _get_rows(
        assignment_result,
        0
    )

    selected_assignment = None

    for assignment in assignments:

        if (
            int(assignment.get("assignment_id", 0))
            == assignment_id
        ):

            selected_assignment = assignment
            break

    if not selected_assignment:

        raise ValueError(
            "Selected BRD assignment was not found."
        )

    if not int(selected_assignment.get("is_active", 0)):

        raise ValueError(
            "Selected BRD assignment is inactive."
        )

    # --------------------------------------------------------
    # Get role-based BRD status options
    # --------------------------------------------------------

    user = _get_user_role(user_id)

    if not user:

        raise ValueError(
            "Invalid or inactive user."
        )

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(
            dictionary=True
        )

        cursor.execute(
            """
            SELECT
                s.status_id,
                s.status_name

            FROM m_brd_status s

            INNER JOIN m_brd_status_role_mapping rm
                ON rm.status_id = s.status_id

            WHERE s.is_active = 1
              AND rm.role_id = %s
              AND rm.can_update = 1
              AND rm.is_active = 1

            ORDER BY
                s.display_order,
                s.status_name
            """,
            (
                int(user["role_id"]),
            )
        )

        allowed_statuses = cursor.fetchall()

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()

    # --------------------------------------------------------
    # Get all active BRD documents
    # --------------------------------------------------------

    documents = _get_shared_brd_documents(
        brd_id,
        user_id
    )

    return {
        "brd": brd,
        "assignment": selected_assignment,
        "allowed_statuses": allowed_statuses,
        "existing_components": [],
        "existing_timeline": [],
        "documents": documents
    }


# ============================================================
# 6. SAVE BRD UPDATE
#
# Existing procedure:
# sp_submit_brd_daily_update
#
# Existing document table:
# brd_documents
#
# Transaction controlled by this service.
# ============================================================

def save_brd_update(payload, user_id):

    connection = None
    cursor = None

    saved_files = []

    try:

        # ----------------------------------------------------
        # Validate input
        # ----------------------------------------------------

        brd_id = int(
            payload.get("brd_id")
        )

        assignment_id = int(
            payload.get("assignment_id")
        )

        user_id = int(user_id)

        development_date = payload.get(
            "development_target_date"
        )

        uat_date = payload.get(
            "uat_target_date"
        )

        status_id = _to_int(
            payload.get("status_id")
        )

        remarks = (
            payload.get("remarks") or ""
        ).strip()

        files = payload.get("files") or []

        if (
            brd_id <= 0
            or assignment_id <= 0
            or user_id <= 0
        ):

            raise ValueError(
                "Invalid BRD or assignment information."
            )

        if not development_date or not uat_date:

            raise ValueError(
                "Both target dates are mandatory."
            )

        if uat_date < development_date:

            raise ValueError(
                "UAT Target Date cannot be earlier than "
                "Development Target Date."
            )

        # ----------------------------------------------------
        # Validate multiple attachments
        # ----------------------------------------------------

        valid_files = _validate_attachments(files)

        # ----------------------------------------------------
        # Resolve upload directory
        # ----------------------------------------------------

        upload_root = _get_upload_root()

        # ----------------------------------------------------
        # Start database transaction
        # ----------------------------------------------------

        connection = get_db_connection()

        connection.start_transaction()

        cursor = connection.cursor(
            dictionary=True
        )

        # ----------------------------------------------------
        # Verify assignment and BRD relationship
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT
                assignment_id,
                brd_id

            FROM brd_assignments

            WHERE assignment_id = %s
              AND brd_id = %s
              AND is_active = 1

            FOR UPDATE
            """,
            (
                assignment_id,
                brd_id
            )
        )

        assignment = cursor.fetchone()

        if not assignment:

            raise ValueError(
                "Active BRD assignment not found."
            )

        # ----------------------------------------------------
        # Call existing stored procedure
        # ----------------------------------------------------

        cursor.callproc(
            "sp_submit_brd_daily_update",
            (
                assignment_id,
                development_date,
                uat_date,
                status_id,
                remarks or None,
                user_id
            )
        )

        procedure_rows = []

        for result_cursor in cursor.stored_results():

            procedure_rows.extend(
                result_cursor.fetchall()
            )

            result_cursor.close()

        if not procedure_rows:

            raise RuntimeError(
                "BRD update procedure did not return a result."
            )

        procedure_result = procedure_rows[0]

        if not procedure_result.get("success"):

            raise RuntimeError(
                procedure_result.get(
                    "message",
                    "BRD update could not be saved."
                )
            )

        update_id = int(
            procedure_result["update_id"]
        )

        if update_id <= 0:

            raise RuntimeError(
                "Invalid generated BRD update ID."
            )

        # ----------------------------------------------------
        # Save attachments and metadata
        # ----------------------------------------------------

        update_folder_relative = os.path.join(
            str(brd_id),
            "updates",
            str(update_id)
        )

        update_folder = os.path.abspath(
            os.path.join(
                upload_root,
                update_folder_relative
            )
        )

        if os.path.commonpath(
            [upload_root, update_folder]
        ) != upload_root:

            raise ValueError(
                "Invalid attachment storage path."
            )

        os.makedirs(
            update_folder,
            exist_ok=True
        )

        attachment_count = 0

        for item in valid_files:

            uploaded_file = item["file"]

            original_name = item["original_name"]

            extension = item["extension"]

            file_size = item["file_size"]

            stored_name = uuid.uuid4().hex + "." + extension

            destination_path = os.path.join(
                update_folder,
                stored_name
            )

            relative_file_path = os.path.join(
                update_folder_relative,
                stored_name
            ).replace("\\", "/")

            uploaded_file.stream.seek(0)

            uploaded_file.save(
                destination_path
            )

            saved_files.append(
                destination_path
            )

            cursor.execute(
                """
                INSERT INTO brd_documents (
                    brd_id,
                    update_id,
                    document_name,
                    document_type,
                    version_number,
                    file_name,
                    file_path,
                    file_extension,
                    file_size,
                    uploaded_by,
                    uploaded_at,
                    review_status,
                    is_active
                )
                VALUES (
                    %s,
                    %s,
                    %s,
                    'BRD_UPDATE_ATTACHMENT',
                    1,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s,
                    NOW(),
                    'Pending',
                    1
                )
                """,
                (
                    brd_id,
                    update_id,
                    original_name,
                    stored_name,
                    relative_file_path,
                    extension,
                    file_size,
                    user_id
                )
            )

            attachment_count += 1

        # ----------------------------------------------------
        # Commit transaction
        # ----------------------------------------------------

        connection.commit()

        return {
            "update_id": update_id,
            "brd_id": brd_id,
            "assignment_id": assignment_id,
            "status_id": procedure_result.get(
                "status_id"
            ),
            "attachment_count": attachment_count,
            "message": "BRD update submitted successfully."
        }

    except Exception:

        if connection:

            try:
                connection.rollback()

            except Exception:

                logger.exception(
                    "BRD update transaction rollback failed."
                )

        # Remove files written before transaction failure.

        for file_path in saved_files:

            try:

                if os.path.isfile(file_path):
                    os.remove(file_path)

            except OSError:

                logger.exception(
                    "Unable to remove failed attachment: %s",
                    file_path
                )

        raise

    finally:

        if cursor:

            try:
                cursor.close()

            except Exception:

                logger.exception(
                    "Unable to close BRD update cursor."
                )

        if connection:

            try:

                if connection.is_connected():
                    connection.close()

            except Exception:

                logger.exception(
                    "Unable to close BRD update connection."
                )


# ============================================================
# 7. GET BRD DOCUMENT
#
# Retrieves the requested active document directly from
# brd_documents.
#
# Supports:
#   - Main BRD documents (update_id IS NULL)
#   - BRD update attachments (update_id IS NOT NULL)
# ============================================================

def get_brd_update_attachment(document_id, user_id):

    document_id = int(document_id)
    user_id = int(user_id)

    if document_id <= 0 or user_id <= 0:

        raise ValueError(
            "Invalid document or user information."
        )

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(
            dictionary=True
        )

        # ----------------------------------------------------
        # Retrieve requested active document
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT
                document_id,
                brd_id,
                update_id,
                document_name,
                document_type,
                version_number,
                file_name,
                file_path,
                file_extension,
                file_size,
                uploaded_by,
                uploaded_at,
                review_status,
                is_active

            FROM brd_documents

            WHERE document_id = %s
              AND is_active = 1

            LIMIT 1
            """,
            (document_id,)
        )

        document = cursor.fetchone()

        if not document:

            raise ValueError(
                "Document not found or already removed."
            )

        brd_id = int(
            document.get("brd_id") or 0
        )

        if brd_id <= 0:

            raise ValueError(
                "Invalid BRD reference for this document."
            )

        # ----------------------------------------------------
        # Validate user access to the associated BRD
        # ----------------------------------------------------

        brd_result = _execute_read(
            "sp_get_brd_details",
            (
                brd_id,
                user_id
            )
        )

        brd = _get_first_row(
            brd_result,
            0
        )

        if not brd:

            raise ValueError(
                "You do not have permission to view this document."
            )

        return document

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()
