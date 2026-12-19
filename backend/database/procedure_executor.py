from backend.database.db_connection import get_db_connection


def call_procedure(procedure_name, params=(), commit=False):

    connection = None
    cursor = None

    try:
        connection = get_db_connection()

        cursor = connection.cursor(dictionary=True)

        cursor.callproc(procedure_name, params)

        results = []

        for result in cursor.stored_results():
            rows = result.fetchall()

            results.append(rows)

        if commit:
            connection.commit()

        return results

    except Exception:
        if connection:
            connection.rollback()

        raise

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()