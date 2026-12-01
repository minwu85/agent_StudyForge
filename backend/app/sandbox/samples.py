"""Sample coding problems used by seed.py. Test cases are JSON: each is {"args": [...], "expected": ...}.

The first VISIBLE_CASE_COUNT cases are shown to the student as examples; the rest stay hidden so a solution
can't just special-case the examples.
"""

from app.models.question import Difficulty

VISIBLE_CASE_COUNT = 2

SAMPLE_CODING_QUESTIONS = [
    dict(
        title="Sum of even numbers",
        difficulty=Difficulty.EASY,
        function_name="sum_even",
        prompt="Write sum_even(numbers) that returns the sum of the even integers in the list. An empty list, or a list with no even numbers, sums to 0.",
        starter_code="def sum_even(numbers):\n    # your code here\n    pass\n",
        test_cases=[
            {"args": [[1, 2, 3, 4]], "expected": 6},
            {"args": [[]], "expected": 0},
            {"args": [[1, 3, 5]], "expected": 0},
            {"args": [[2, 2]], "expected": 4},
            {"args": [[-2, 3, 10]], "expected": 8},
        ],
    ),
    dict(
        title="Palindrome check",
        difficulty=Difficulty.MEDIUM,
        function_name="is_palindrome",
        prompt="Write is_palindrome(text) that returns True if the text reads the same forwards and backwards, ignoring upper/lower case and any character that is not a letter or digit.",
        starter_code="def is_palindrome(text):\n    # your code here\n    pass\n",
        test_cases=[
            {"args": ["A man, a plan, a canal: Panama"], "expected": True},
            {"args": ["hello"], "expected": False},
            {"args": [""], "expected": True},
            {"args": ["No lemon, no melon"], "expected": True},
            {"args": ["ab"], "expected": False},
        ],
    ),
    dict(
        title="FizzBuzz",
        difficulty=Difficulty.EASY,
        function_name="fizzbuzz",
        prompt='Write fizzbuzz(n) that returns a list of strings for 1 to n: "Fizz" for multiples of 3, "Buzz" for multiples of 5, "FizzBuzz" for both, otherwise the number as a string. fizzbuzz(0) is an empty list.',
        starter_code="def fizzbuzz(n):\n    # your code here\n    pass\n",
        test_cases=[
            {"args": [5], "expected": ["1", "2", "Fizz", "4", "Buzz"]},
            {"args": [0], "expected": []},
            {"args": [15], "expected": ["1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz"]},
            {"args": [1], "expected": ["1"]},
        ],
    ),
    dict(
        title="Reverse the words",
        difficulty=Difficulty.MEDIUM,
        function_name="reverse_words",
        prompt="Write reverse_words(sentence) that returns the words of the sentence in reverse order, joined by single spaces. Extra spaces between or around words are ignored.",
        starter_code="def reverse_words(sentence):\n    # your code here\n    pass\n",
        test_cases=[
            {"args": ["hello world"], "expected": "world hello"},
            {"args": ["a"], "expected": "a"},
            {"args": ["  multiple   spaces here "], "expected": "here spaces multiple"},
            {"args": [""], "expected": ""},
        ],
    ),
]
