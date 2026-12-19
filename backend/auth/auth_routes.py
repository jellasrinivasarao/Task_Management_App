
from flask import Blueprint, request, jsonify, session
from backend.auth.auth_service import authenticate_user

auth_bp = Blueprint("auth", __name__)


# =========================================================
# LOGIN
# =========================================================

@auth_bp.route("/api/auth/login", methods=["POST"])
def login():

    data = request.get_json(silent=True) or {}

    username = str(data.get("username", "")).strip()
    password = data.get("password", "")

    if not isinstance(password, str):
        return jsonify({
            "success": False,
            "message": "Invalid username or password."
        }), 400

    try:

        success, message, user = authenticate_user(username, password)

        if not success:
            return jsonify({
                "success": False,
                "message": message
            }), 401

        session.clear()
        session.permanent = True

        session["user_id"] = user["user_id"]
        session["username"] = user["username"]
        session["full_name"] = user["full_name"]
        session["role_id"] = user["role_id"]
        session["role_name"] = user["role_name"]
        session["spoc_id"] = user["spoc_id"]
        session["user_role"] = user["user_role"]

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "redirect_url": "/home"
        }), 200

    except Exception as error:

        print("Login error:", error)

        return jsonify({
            "success": False,
            "message": "Unable to process login. Please try again."
        }), 500


# =========================================================
# GET LOGGED-IN USER DETAILS
# =========================================================

@auth_bp.route("/api/auth/me", methods=["GET"])
def get_current_user():

    if not session.get("user_id"):
        return jsonify({
            "success": False,
            "message": "Session expired. Please login again."
        }), 401

    return jsonify({
        "success": True,
        "user": {
            "user_id": session.get("user_id"),
            "username": session.get("username"),
            "full_name": session.get("full_name"),
            "role_id": session.get("role_id"),
            "role_name": session.get("role_name"),
            "user_role": session.get("user_role"),
            "spoc_id": session.get("spoc_id")
        }
    }), 200


# =========================================================
# LOGOUT
# =========================================================

@auth_bp.route("/api/auth/logout", methods=["POST"])
def logout():

    session.clear()

    return jsonify({
        "success": True,
        "message": "Logged out successfully.",
        "redirect_url": "/login"
    }), 200
