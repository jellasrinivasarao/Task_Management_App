
from werkzeug.security import check_password_hash

from backend.database.procedure_executor import call_procedure


def authenticate_user(username, password):
    """
    Authenticate a user using the existing sp_login_user procedure.

    Returns:
        (True, message, user_details) on success
        (False, message, None) on failure
    """

    if not username or not password:
        return False, "Username and password are required.", None

    try:
        # Fetch user details using the stored procedure.
        result = call_procedure(
            "sp_login_user",
            (username.strip(),),
            commit=False
        )

        # Check whether the procedure returned a user.
        if not result or not result[0]:
            return False, "Invalid username or password.", None

        user = result[0][0]

        # Check account status.
        if not user.get("is_active"):
            return False, "Invalid username or password.", None

        stored_hash = user.get("password_hash")

        if not stored_hash:
            return False, "Invalid username or password.", None

        # Verify the submitted password against the stored hash.
        try:
            password_valid = check_password_hash(
                stored_hash,
                password
            )
        except (ValueError, TypeError):
            password_valid = False

        if not password_valid:
            return False, "Invalid username or password.", None

        # Never put password_hash into the Flask session.
        user_details = {
            "user_id": user["user_id"],
            "username": user["username"],
            "full_name": user["full_name"],
            "role_id": user["role_id"],
            "role_name": user["role_name"],
            "spoc_id": user["spoc_id"],
            "user_role": user["user_role"]
        }

        return True, "Login successful.", user_details

    except Exception:
        # Log the actual exception server-side in a later step.
        raise
