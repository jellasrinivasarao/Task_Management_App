
from backend.database.procedure_executor import call_procedure


def test_procedure():
    try:
        print("Testing MySQL stored procedure...")

        result = call_procedure(
            procedure_name="sp_get_categories",
            params=(),
            commit=False
        )

        print("\nSUCCESS: Stored procedure executed.")
        print("Procedure: sp_get_categories")

        print("\nReturned Data:")

        if not result:
            print("No result returned.")
            return

        for result_set_number, result_set in enumerate(result, start=1):
            print(f"\nResult Set {result_set_number}:")

            if not result_set:
                print("No records found.")
                continue

            for row in result_set:
                print(row)

    except Exception as error:
        print("\nFAILED: Stored procedure execution.")
        print("Error:", error)


if __name__ == "__main__":
    test_procedure()
