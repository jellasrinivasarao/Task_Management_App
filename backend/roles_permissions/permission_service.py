
from backend.database.procedure_executor import call_procedure


# =========================================================
# GET ROLE PERMISSIONS
# =========================================================

def get_role_permissions(role_id):

    if not role_id:
        return []

    result = call_procedure(
        "sp_get_effective_page_permissions",
        (int(role_id),),
        commit=False
    )

    if not result or not result[0]:
        return []

    return result[0]


# =========================================================
# GET ACCESSIBLE PAGES
# =========================================================

def get_accessible_pages(role_id):

    permissions = get_role_permissions(role_id)

    return [
        permission
        for permission in permissions
        if int(permission.get("can_view", 0)) == 1
    ]


# =========================================================
# GET ACTIVE ROLES
# =========================================================

def get_permission_roles():

    result = call_procedure(
        "sp_get_roles_for_permission",
        (),
        commit=False
    )

    if not result or not result[0]:
        return []

    return result[0]


# =========================================================
# GET ACTIVE APPLICATION PAGES
# =========================================================

def get_permission_pages():

    result = call_procedure(
        "sp_get_active_pages",
        (),
        commit=False
    )

    if not result or not result[0]:
        return []

    return result[0]


# =========================================================
# SAVE ROLE PAGE PERMISSION
# =========================================================

def save_role_page_permission(role_id, page_id, permissions, user_id):

    if not role_id or not page_id or not user_id:
        raise ValueError(
            "Role, page and logged-in user are required"
        )

    permission_fields = [
        "can_view",
        "can_add",
        "can_edit",
        "can_delete",
        "can_approve",
        "can_upload",
        "can_download"
    ]

    values = []

    for field in permission_fields:

        value = permissions.get(field, 0)

        if value not in (0, 1, False, True):
            raise ValueError(
                "Invalid permission value: " + field
            )

        values.append(int(value))

    result = call_procedure(
        "sp_save_role_page_permission",
        (
            int(role_id),
            int(page_id),
            *values,
            int(user_id)
        ),
        commit=True
    )

    return result
