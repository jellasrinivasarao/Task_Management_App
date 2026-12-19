
import re

from werkzeug.security import generate_password_hash

from backend.database.procedure_executor import call_procedure


# =========================================================
# EMAIL VALIDATION
# =========================================================

def validate_email(email):

    if not email or not email.strip():
        raise ValueError("Email ID is required.")

    email = email.strip().lower()

    if len(email) > 254:
        raise ValueError("Email ID cannot exceed 254 characters.")

    email_pattern = r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"

    if not re.match(email_pattern, email):
        raise ValueError("Please enter a valid email address.")

    return email


# =========================================================
# ROLE MASTER
# =========================================================

def get_user_roles(user_id):

    result = call_procedure(
        "sp_get_role_master",
        (user_id,),
        commit=False
    )

    if not result or not result[0]:
        return []

    return [
        role for role in result[0]
        if int(role.get("is_active", 0)) == 1
    ]


# =========================================================
# SPOC MASTER
# =========================================================

def get_all_spocs():

    result = call_procedure(
        "sp_get_all_spocs",
        (),
        commit=False
    )

    if not result or not result[0]:
        return []

    return [
        spoc for spoc in result[0]
        if int(spoc.get("is_active", 0)) == 1
    ]


# =========================================================
# USER LIST
# =========================================================

def get_user_list(user_id):

    result = call_procedure(
        "sp_get_user_list",
        (user_id,),
        commit=False
    )

    if not result or not result[0]:
        return []

    return result[0]


# =========================================================
# USER DETAILS
# =========================================================

def get_user_details(target_user_id, user_id):

    result = call_procedure(
        "sp_get_user_details",
        (target_user_id, user_id),
        commit=False
    )

    if not result or not result[0]:
        return None

    return result[0][0]


# =========================================================
# CREATE USER
# =========================================================

def create_user(
    username,
    password,
    full_name,
    email,
    role_id,
    spoc_id,
    created_by
):

    if not username or not username.strip():
        raise ValueError("Username is required.")

    if not full_name or not full_name.strip():
        raise ValueError("Full name is required.")

    if not password:
        raise ValueError("Password is required.")

    if len(password) < 8:
        raise ValueError("Password must contain at least 8 characters.")

    if not role_id:
        raise ValueError("Please select a role.")

    email = validate_email(email)

    password_hash = generate_password_hash(password)

    result = call_procedure(
        "sp_create_user",
        (
            username.strip(),
            password_hash,
            full_name.strip(),
            email,
            int(role_id),
            int(spoc_id) if spoc_id else None,
            created_by
        ),
        commit=True
    )

    if not result or not result[0]:
        raise RuntimeError("Unable to create user.")

    return result[0][0]


# =========================================================
# UPDATE USER
# =========================================================

def update_user(
    target_user_id,
    username,
    password,
    full_name,
    email,
    role_id,
    spoc_id,
    updated_by
):

    if not username or not username.strip():
        raise ValueError("Username is required.")

    if not full_name or not full_name.strip():
        raise ValueError("Full name is required.")

    if not role_id:
        raise ValueError("Please select a role.")

    email = validate_email(email)

    password_hash = None

    if password:

        if len(password) < 8:
            raise ValueError("Password must contain at least 8 characters.")

        password_hash = generate_password_hash(password)

    result = call_procedure(
        "sp_update_user",
        (
            target_user_id,
            username.strip(),
            password_hash,
            full_name.strip(),
            email,
            int(role_id),
            int(spoc_id) if spoc_id else None,
            updated_by
        ),
        commit=True
    )

    if not result or not result[0]:
        raise RuntimeError("Unable to update user.")

    return result[0][0]

def update_user_status(target_user_id, is_active, updated_by):

    if is_active not in (0, 1, False, True):
        raise ValueError("Invalid user status.")

    if not target_user_id or not updated_by:
        raise ValueError("User ID and updated by are required.")

    result = call_procedure(
        "sp_update_user_status",
        (
            int(target_user_id),
            int(is_active),
            int(updated_by)
        ),
        commit=True
    )

    if not result or not result[0]:
        return {
            "success": True,
            "message": "User status updated successfully."
        }

    return result[0][0]
