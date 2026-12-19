
from flask import Blueprint, render_template, session, redirect, jsonify

from backend.roles_permissions.permission_service import get_accessible_pages


# Create Home Blueprint
home_bp = Blueprint("home", __name__)


# Home Page
@home_bp.route("/home", methods=["GET"])
def home_page():

    if not session.get("user_id"):
        return redirect("/login")

    return render_template("home/home.html")


# Get Logged-in User Details
@home_bp.route("/api/auth/me", methods=["GET"])
def current_user():

    if not session.get("user_id"):
        return jsonify({
            "success": False,
            "message": "Session expired."
        }), 401

    return jsonify({
        "success": True,
        "user": {
            "user_id": session.get("user_id"),
            "username": session.get("username"),
            "full_name": session.get("full_name"),
            "role_id": session.get("role_id"),
            "role_name": session.get("role_name"),
            "spoc_id": session.get("spoc_id")
        }
    }), 200


# Get Role-Based Application Permissions
@home_bp.route("/api/permissions/my-pages", methods=["GET"])
def my_pages():

    if not session.get("user_id"):
        return jsonify({
            "success": False,
            "message": "Session expired."
        }), 401

    try:

        role_id = session.get("role_id")

        if not role_id:
            return jsonify({
                "success": False,
                "message": "User role is not configured."
            }), 403

        pages = get_accessible_pages(role_id)

        return jsonify({
            "success": True,
            "pages": pages
        }), 200

    except Exception:
        return jsonify({
            "success": False,
            "message": "Unable to retrieve role permissions."
        }), 500
