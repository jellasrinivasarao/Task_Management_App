
from flask import Flask, jsonify, render_template, session, redirect

from backend.config import Config
from backend.auth.auth_routes import auth_bp
from backend.home.home_routes import home_bp
from backend.users.user_routes import users_bp
from backend.roles_permissions.permission_routes import permissions_bp
from backend.tasks.task_routes import tasks_bp
from backend.tasks.task_update_routes import task_update_bp
from backend.brd.brd_routes import brd_bp
from backend.brd_updates.brd_updates_routes import brd_updates_bp

def create_app():

    app = Flask(
        __name__,
        template_folder="frontend/pages",
        static_folder="frontend/assets",
        static_url_path="/assets"
    )

    app.config.from_object(Config)

    app.config.update(
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SECURE=False,  # Set True when using HTTPS
        SESSION_COOKIE_SAMESITE="Lax",
        PERMANENT_SESSION_LIFETIME=1800
    )

    # Register application blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(home_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(permissions_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(task_update_bp)
    app.register_blueprint(brd_bp)
    app.register_blueprint(brd_updates_bp)

    # Login page
    @app.route("/", methods=["GET"])
    def index():
        return render_template("login/login.html")

    @app.route("/login", methods=["GET"])
    def login_page():
        return render_template("login/login.html")

    # Health check
    @app.route("/health", methods=["GET"])
    def health_check():
        return jsonify({
            "success": True,
            "message": "Task Management Application is running."
        }), 200

    # Common layout test
    @app.route("/layout-test", methods=["GET"])
    def layout_test():

        if not session.get("user_id"):
            return redirect("/login")

        return render_template(
            "common/layout_test.html",
            page_title="Layout Test"
        )

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=Config.DEBUG
    )
