from backend.database.db_connection import get_db_connection


def test_connection():

    connection = None

    try:
        connection = get_db_connection()

        if connection.is_connected():
            db_info = connection.get_server_info()

            print("SUCCESS: MySQL connection established.")
            print("MySQL Server Version:", db_info)
            print("Database:", connection.database)

    except Exception as error:
        print("FAILED: MySQL connection error.")
        print("Error:", error)

    finally:
        if connection and connection.is_connected():
            connection.close()


if __name__ == "__main__":
    test_connection()