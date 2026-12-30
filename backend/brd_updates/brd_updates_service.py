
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
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "xlsm",
    "xlsb",
    "csv",
    "ppt",
    "pptx",
    "pptm",
    "msg",
    "eml",
    "txt",
    "rtf",
    "log",
    "json",
    "xml",
    "md",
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
    "zip",
    "7z",
    "rar",
    "tar",
    "gz",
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


def _is_safe_storage_path(base_path, target_path):

    base_path = os.path.abspath(base_path)
    target_path = os.path.abspath(target_path)

    try:

        common_path = os.path.commonpath(
            [base_path, target_path]
        )

        return os.path.normcase(common_path) == os.path.normcase(
            base_path
        )

    except ValueError:

        return False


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

    documents = brd_service.get_brd_documents(
        int(brd_id),
        int(user_id)
    )

    return documents or []


# ============================================================
# 1. MASTER DATA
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
# ============================================================


# ============================================================
# 5. BRD UPDATE FORM DATA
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
    # GET BRD DETAILS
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
    # GET BRD ASSIGNMENTS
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
    # VALIDATE USER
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

        # ----------------------------------------------------
        # GET ALLOWED STATUS OPTIONS
        # ----------------------------------------------------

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

        # ----------------------------------------------------
        # GET EXISTING VENDOR DETAILS
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT
                vendor_id,
                vendor_remarks

            FROM brd_vendor_updates

            WHERE brd_id = %s

            ORDER BY vendor_update_id DESC

            LIMIT 1
            """,
            (
                brd_id,
            )
        )

        vendor = cursor.fetchone()

        if not vendor:

            vendor = {
                "vendor_id": "",
                "vendor_remarks": ""
            }

        # ----------------------------------------------------
        # GET EXISTING ACTIVE VENDOR DOCUMENTS
        # ----------------------------------------------------

        cursor.execute(
            """
            SELECT
                vd.vendor_document_id,
                vd.brd_id,
                vd.vendor_update_id,
                vd.document_name,
                vd.file_name,
                vd.file_path,
                vd.file_extension,
                vd.file_size,
                vd.uploaded_by,
                u.full_name AS uploaded_by_name,
                vd.uploaded_at,
                vd.is_active,
                'VENDOR' AS source

            FROM brd_vendor_documents vd

            LEFT JOIN users u
                ON u.user_id = vd.uploaded_by

            WHERE vd.brd_id = %s
              AND vd.is_active = 1

            ORDER BY
                vd.uploaded_at DESC,
                vd.vendor_document_id DESC
            """,
            (
                brd_id,
            )
        )

        vendor_documents = cursor.fetchall()

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()

    # --------------------------------------------------------
    # GET EXISTING SHARED BRD / EMRI DOCUMENTS
    # --------------------------------------------------------

    # documents = _get_shared_brd_documents(
    #     brd_id,
    #     user_id
    # )
    all_shared_documents = _get_shared_brd_documents(
    brd_id,
    user_id
    )

    documents = [
        doc for doc in all_shared_documents
        if str(doc.get("source") or "EMRI").strip().upper() != "VENDOR"
    ]
    # --------------------------------------------------------
    # RETURN FORM DATA
    # --------------------------------------------------------

    return {
        "brd": brd,
        "assignment": selected_assignment,
        "allowed_statuses": allowed_statuses,
        "existing_components": [],
        "existing_timeline": [],
        "documents": documents,
        "vendor": vendor,
        "vendor_documents": vendor_documents
    }


# ============================================================
# 6. SAVE BRD UPDATE
# ============================================================


def save_brd_update(payload, user_id):

    connection = None
    cursor = None
    saved_files = []

    try:

        # ----------------------------------------------------
        # 1. VALIDATE INPUT
        # ----------------------------------------------------

        brd_id = int(payload.get("brd_id"))
        assignment_id = int(payload.get("assignment_id"))
        user_id = int(user_id)

        development_date = payload.get("development_target_date")
        uat_date = payload.get("uat_target_date")

        status_id = _to_int(payload.get("status_id"))

        remarks = (payload.get("remarks") or "").strip()

        # EMRI attachments
        files = payload.get("files") or []

        # Vendor information
        vendor_id = (payload.get("vendor_id") or "").strip()
        vendor_remarks = (payload.get("vendor_remarks") or "").strip()

        vendor_files = payload.get("vendor_files") or []

        attachment_count = 0
        vendor_attachment_count = 0
        vendor_update_id = None

        if brd_id <= 0 or assignment_id <= 0 or user_id <= 0:
            raise ValueError("Invalid BRD or assignment information.")

        if not development_date or not uat_date:
            raise ValueError("Both target dates are mandatory.")

        if uat_date < development_date:
            raise ValueError(
                "UAT Target Date cannot be earlier than Development Target Date."
            )

        # ----------------------------------------------------
        # 2. VALIDATE EMRI FILES
        # ----------------------------------------------------

        valid_files = _validate_attachments(files)

        # ----------------------------------------------------
        # 3. VALIDATE VENDOR FILES
        # ----------------------------------------------------

        valid_vendor_files = _validate_attachments(vendor_files)

        logger.info("========== BRD VENDOR SAVE DEBUG ==========")
        logger.info("BRD ID: %s", brd_id)
        logger.info("Assignment ID: %s", assignment_id)
        logger.info("Vendor ID received: %s", vendor_id)
        logger.info("Vendor remarks: %s", vendor_remarks)
        logger.info("Raw Vendor files received: %s", len(vendor_files))
        logger.info("Valid Vendor files: %s", len(valid_vendor_files))

        for item in valid_vendor_files:
            logger.info(
                "Vendor file received: %s | Size: %s",
                item["original_name"],
                item["file_size"]
            )

        logger.info("===========================================")

        # ----------------------------------------------------
        # 4. RESOLVE UPLOAD DIRECTORY
        # ----------------------------------------------------

        upload_root = _get_upload_root()

        os.makedirs(upload_root, exist_ok=True)

        # ----------------------------------------------------
        # 5. START DATABASE TRANSACTION
        # ----------------------------------------------------

        connection = get_db_connection()
        connection.start_transaction()

        cursor = connection.cursor(dictionary=True)

        # ----------------------------------------------------
        # 6. VERIFY BRD ASSIGNMENT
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
            (assignment_id, brd_id)
        )

        assignment = cursor.fetchone()

        if not assignment:
            raise ValueError("Active BRD assignment not found.")
          
         # ========================================================
            # 7. VENDOR ID VALIDATION
            # ========================================================

            confirm_vendor_change = str(
                    payload.get("confirm_vendor_change", "false")
                ).strip().lower() in ("true", "1", "yes")

                # Get the latest Vendor ID for this BRD.
                # DESC is important because a confirmed change creates
                # a new Vendor daily update with the new Vendor ID.
            cursor.execute(
                    """
                    SELECT vendor_id
                    FROM brd_vendor_updates
                    WHERE brd_id = %s
                    AND vendor_id IS NOT NULL
                    AND TRIM(vendor_id) <> ''
                    ORDER BY vendor_update_id DESC
                    LIMIT 1
                    FOR UPDATE
                    """,
                    (brd_id,)
                )

            existing_vendor = cursor.fetchone()

            if existing_vendor:
                    existing_vendor_id = str(
                        existing_vendor.get("vendor_id") or ""
                    ).strip()

                    submitted_vendor_id = str(vendor_id or "").strip()

                    # A different Vendor ID requires user confirmation.
                    if (
                        submitted_vendor_id
                        and submitted_vendor_id != existing_vendor_id
                        and not confirm_vendor_change
                    ):
                        raise ValueError(
                            "VENDOR_ID_CONFIRMATION_REQUIRED"
                        )

                    # If the Vendor ID field is blank, retain the existing ID.
                    if not submitted_vendor_id:
                        vendor_id = existing_vendor_id


            

        # ----------------------------------------------------
        # 8. SAVE EMRI DAILY UPDATE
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
            procedure_rows.extend(result_cursor.fetchall())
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

        update_id = int(procedure_result.get("update_id", 0))

        if update_id <= 0:
            raise RuntimeError("Invalid generated BRD update ID.")

        # ====================================================
        # 9. SAVE EMRI ATTACHMENTS
        # ====================================================

        update_folder_relative = os.path.join(
            str(brd_id),
            "updates",
            str(update_id)
        )

        update_folder = os.path.abspath(
            os.path.join(upload_root, update_folder_relative)
        )

        if not _is_safe_storage_path(upload_root, update_folder):
            raise ValueError("Invalid attachment storage path.")

        os.makedirs(update_folder, exist_ok=True)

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
            uploaded_file.save(destination_path)

            saved_files.append(destination_path)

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

        # ====================================================
        # 10. SAVE VENDOR INFORMATION AND DOCUMENTS
        # ====================================================

        if vendor_id or vendor_remarks or valid_vendor_files:

            # ------------------------------------------------
            # 10.1 SAVE VENDOR DAILY UPDATE
            # ------------------------------------------------

            cursor.callproc(
                "sp_save_brd_vendor_update",
                (
                    brd_id,
                    assignment_id,
                    update_id,
                    vendor_id or None,
                    vendor_remarks or None,
                    user_id
                )
            )

            vendor_procedure_rows = []

            for result_cursor in cursor.stored_results():
                vendor_procedure_rows.extend(result_cursor.fetchall())
                result_cursor.close()

            if not vendor_procedure_rows:
                raise RuntimeError(
                    "Vendor update procedure did not return a result."
                )

            vendor_result = vendor_procedure_rows[0]

            if not vendor_result.get("success"):
                raise RuntimeError(
                    vendor_result.get(
                        "message",
                        "Vendor update could not be saved."
                    )
                )

            vendor_update_id = int(
                vendor_result.get("vendor_update_id", 0)
            )

            if vendor_update_id <= 0:
                raise RuntimeError("Invalid Vendor Update ID.")

            logger.info(
                "Vendor update created. BRD ID: %s, Vendor Update ID: %s",
                brd_id,
                vendor_update_id
            )

            # ------------------------------------------------
            # 10.2 CREATE VENDOR FOLDER
            #
            # uploads/brd_documents/10/vendor/10/
            # ------------------------------------------------

            vendor_folder_relative = os.path.join(
                str(brd_id),
                "vendor",
                str(brd_id)
            )

            vendor_folder = os.path.abspath(
                os.path.join(
                    upload_root,
                    vendor_folder_relative
                )
            )

            if not _is_safe_storage_path(upload_root, vendor_folder):
                raise ValueError(
                    "Invalid Vendor attachment storage path."
                )

            os.makedirs(vendor_folder, exist_ok=True)

            logger.info(
                "Vendor folder: %s",
                vendor_folder
            )

            # ------------------------------------------------
            # 10.3 PROCESS EACH VENDOR DOCUMENT
            # ------------------------------------------------

            for item in valid_vendor_files:

                uploaded_file = item["file"]
                original_name = item["original_name"]
                extension = item["extension"]
                file_size = item["file_size"]

                stored_name = uuid.uuid4().hex + "." + extension

                destination_path = os.path.join(
                    vendor_folder,
                    stored_name
                )

                relative_file_path = os.path.join(
                    vendor_folder_relative,
                    stored_name
                ).replace("\\", "/")

                # Save physical file
                uploaded_file.stream.seek(0)
                uploaded_file.save(destination_path)

                if not os.path.isfile(destination_path):
                    raise RuntimeError(
                        "Vendor physical file was not created: {}".format(
                            original_name
                        )
                    )

                saved_files.append(destination_path)

                logger.info(
                    "Vendor physical file saved: %s",
                    destination_path
                )

                # --------------------------------------------
                # INSERT DOCUMENT DETAILS INTO DATABASE
                # --------------------------------------------

                cursor.callproc(
                    "sp_save_brd_vendor_document",
                    (
                        brd_id,
                        vendor_update_id,
                        original_name,
                        stored_name,
                        relative_file_path,
                        extension,
                        file_size,
                        user_id
                    )
                )

                document_procedure_rows = []

                for result_cursor in cursor.stored_results():
                    document_procedure_rows.extend(
                        result_cursor.fetchall()
                    )
                    result_cursor.close()

                if not document_procedure_rows:
                    raise RuntimeError(
                        "Vendor document procedure did not return a result "
                        "for: {}".format(original_name)
                    )

                document_result = document_procedure_rows[0]

                if not document_result.get("success"):
                    raise RuntimeError(
                        document_result.get(
                            "message",
                            "Vendor document could not be saved."
                        )
                    )

                vendor_attachment_count += 1

                logger.info(
                    "Vendor document database record saved. "
                    "Document ID: %s, File: %s",
                    document_result.get("vendor_document_id"),
                    original_name
                )

        # ----------------------------------------------------
        # 11. COMMIT TRANSACTION
        # ----------------------------------------------------

        connection.commit()

        logger.info(
            "BRD update successfully committed. "
            "BRD ID: %s, Update ID: %s, Vendor Update ID: %s, "
            "EMRI files: %s, Vendor files: %s",
            brd_id,
            update_id,
            vendor_update_id,
            attachment_count,
            vendor_attachment_count
        )

        return {
            "update_id": update_id,
            "brd_id": brd_id,
            "assignment_id": assignment_id,
            "status_id": procedure_result.get("status_id"),
            "attachment_count": attachment_count,
            "vendor_update_id": vendor_update_id,
            "vendor_attachment_count": vendor_attachment_count,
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

        # Remove files saved before transaction failure.
        for file_path in saved_files:
            try:
                if os.path.isfile(file_path):
                    os.remove(file_path)
            except OSError:
                logger.exception(
                    "Unable to remove failed attachment: %s",
                    file_path
                )

        logger.exception("BRD update save failed.")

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
# 7. GET EMRI BRD DOCUMENT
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
        # RETRIEVE REQUESTED ACTIVE EMRI DOCUMENT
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
        # VALIDATE USER ACCESS TO ASSOCIATED BRD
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

def get_brd_update_vendor_documents(brd_id):

    connection = None
    cursor = None

    try:

        connection = get_db_connection()

        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT
                vd.vendor_document_id,
                vd.brd_id,
                vd.vendor_update_id,
                vd.document_name,
                vd.file_name,
                vd.file_path,
                vd.file_extension,
                vd.file_size,
                vd.uploaded_by,
                u.full_name AS uploaded_by_name,
                vd.uploaded_at,
                vd.is_active,
                'VENDOR' AS source

            FROM brd_vendor_documents vd

            LEFT JOIN users u
                ON u.user_id = vd.uploaded_by

            WHERE vd.brd_id = %s
              AND vd.is_active = 1

            ORDER BY
                vd.uploaded_at DESC,
                vd.vendor_document_id DESC
            """,
            (int(brd_id),)
        )

        return cursor.fetchall()

    finally:

        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# ============================================================
# DEACTIVATE VENDOR BRD DOCUMENT
# Stored Procedure: sp_deactivate_brd_vendor_document
# ============================================================

def deactivate_brd_update_vendor_document(
    document_id,
    user_id
):

    try:

        document_id = int(document_id)
        user_id = int(user_id)

    except (TypeError, ValueError):

        raise ValueError(
            "Invalid document or user information."
        )

    if document_id <= 0 or user_id <= 0:

        raise ValueError(
            "Invalid document or user information."
        )

    try:

        # Execute stored procedure

        result = call_procedure(
            "sp_deactivate_brd_vendor_document",
            (
                document_id,
                user_id
            ),
            commit=True
        )

        # Read stored procedure response

        rows = (
            result[0]
            if result and len(result) > 0
            else []
        )

        if not rows:

            raise RuntimeError(
                "Vendor document removal returned no result."
            )

        return rows[0]

    except Exception as exc:

        error_message = str(exc)

        known_errors = [
            "Invalid or inactive user",
            "Vendor document not found or already removed",
            "BRD not found",
            "You do not have permission to remove this document",
            "Vendor document could not be removed"
        ]

        for message in known_errors:

            if message.lower() in error_message.lower():

                raise ValueError(message)

        logger.exception(
            "Error deactivating Vendor document. "
            "Document ID: %s, User ID: %s",
            document_id,
            user_id
        )

        raise

# ============================================================
# GET BRD VENDOR DOCUMENT ATTACHMENT
#
# Stored Procedure:
# sp_get_brd_vendor_document_details
#
# Returns one active vendor document.
# ============================================================

def get_brd_update_vendor_attachment(
    document_id,
    brd_id,
    vendor_id,
    user_id
):
    try:
        document_id = int(document_id)
        brd_id = int(brd_id)
        user_id = int(user_id)
        vendor_id = str(vendor_id or "").strip()

    except (TypeError, ValueError):
        raise ValueError(
            "Invalid vendor document information."
        )

    if (
        document_id <= 0
        or brd_id <= 0
        or user_id <= 0
        or not vendor_id
    ):
        raise ValueError(
            "Invalid vendor document information."
        )

    # Validate user access to BRD
    brd_result = _execute_read(
        "sp_get_brd_details",
        (brd_id, user_id)
    )

    brd = _get_first_row(brd_result, 0)

    if not brd:
        raise ValueError(
            "You do not have permission to view this document."
        )

    # Retrieve the specific vendor document
    result_sets = _execute_read(
        "sp_get_brd_vendor_document_details",
        (
            document_id,
            brd_id,
            vendor_id
        )
    )

    document = _get_first_row(result_sets, 0)

    if not document:
        raise ValueError(
            "Vendor document not found or already removed."
        )

    return document

# ============================================================
# GET BRD VENDOR HISTORY
#
# Stored Procedure:
# sp_get_brd_vendor_history
#
# Result Set 1: Vendor update history
# Result Set 2: Vendor documents
# ============================================================

def get_brd_vendor_history(
    brd_id,
    vendor_id,
    user_id
):
    try:
        brd_id = int(brd_id)
        user_id = int(user_id)
        vendor_id = str(vendor_id or "").strip()

    except (TypeError, ValueError):
        raise ValueError(
            "Invalid BRD, Vendor or user information."
        )

    if brd_id <= 0 or user_id <= 0 or not vendor_id:
        raise ValueError(
            "Invalid BRD, Vendor or user information."
        )

    # Validate user access to BRD
    brd_result = _execute_read(
        "sp_get_brd_details",
        (brd_id, user_id)
    )

    brd = _get_first_row(brd_result, 0)

    if not brd:
        raise ValueError(
            "BRD details not found or you do not have permission."
        )

    # Retrieve vendor history and documents
    result_sets = _execute_read(
        "sp_get_brd_vendor_history",
        (brd_id, vendor_id)
    )

    return {
        "brd_id": brd_id,
        "vendor_id": vendor_id,
        "history": _get_rows(result_sets, 0),
        "documents": _get_rows(result_sets, 1)
    }