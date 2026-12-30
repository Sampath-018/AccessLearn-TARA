// Introductory programming courses with hands-on exercises in Code Studio.
export const programmingMaterialV1 = [
  [
    "C Programming",
    "Learn C syntax, input and output, branching, loops, arrays, functions and pointers through hands-on programs.",
    "Beginner",
    [
      [
        "C fundamentals",
        [
          [
            "Your first C program",
            "C programs are compiled into executable machine code. Start with #include <stdio.h> for standard input and output. The main function is the entry point. A return value of 0 indicates success.\n\n```\n#include <stdio.h>\n\nint main(void) {\n    printf(\"Hello, world!\\n\");\n    return 0;\n}\n```\n\nPractice: Run Hello world in C Code Studio. Change the printed message, then run again."
          ],
          [
            "Variables, operators and input",
            "Declare variables with a type: int for integers, double for decimal values and char for characters. Use %d with printf to print an int. scanf reads input; &a supplies the address of a, so scanf can store the value there. Check its return value before using input.\n\n```\nint a, b;\nif (scanf(\"%d%d\", &a, &b) == 2) {\n    printf(\"%d\\n\", a + b);\n}\n```\n\nPractice: Load Operators and input. Enter 7 5, expect 12. Try multiplication with a * b."
          ]
        ],
        "Which function is the entry point of a C program?",
        [
          "main",
          "printf",
          "scanf"
        ],
        0
      ],
      [
        "Decisions and loops",
        [
          [
            "Conditional statements",
            "Use if and else to choose between branches. The remainder operator % returns the remainder of integer division. A number is even when n % 2 == 0. Use == for comparison, not the assignment operator =.\n\n```\nif (n % 2 == 0) {\n    printf(\"Even\\n\");\n} else {\n    printf(\"Odd\\n\");\n}\n```\n\nPractice: Run Conditional statements with input 13, then 8. Add a test case for 0."
          ],
          [
            "For and while loops",
            "A for loop has initialization, a condition and an update. A while loop repeats while its condition is true. Ensure the condition eventually becomes false. A loop can accumulate a total without storing every value.\n\n```\nint sum = 0;\nfor (int i = 1; i <= 5; i++) {\n    sum += i;\n}\nprintf(\"%d\\n\", sum);\n```\n\nPractice: Run For loop. Modify it to compute the sum from 1 to 5. Expected output: 15."
          ]
        ],
        "What is the value of 13 % 2?",
        [
          "0",
          "1",
          "6"
        ],
        1
      ],
      [
        "Arrays, functions and memory",
        [
          [
            "Arrays and strings",
            "An array stores a fixed number of values of the same type. C arrays are indexed from 0. Never access an element outside its bounds. A C string is a char array ending with the null character. Leave room for that terminator.\n\n```\nint marks[] = {75, 80, 95};\nint sum = 0;\nfor (int i = 0; i < 3; i++) {\n    sum += marks[i];\n}\nprintf(\"%d\\n\", sum);\n```\n\nPractice: Use Arrays and lists. Add a fourth mark and update the loop bound. Check your new sum."
          ],
          [
            "Functions, pointers and structures",
            "A function groups reusable logic. Parameters receive values and return passes back a result. A pointer stores an address; *p accesses the object it points to. A struct groups related data. Only dereference valid pointers to live objects.\n\n```\nint square(int x) {\n    return x * x;\n}\n\n// In main:\nint value = 6;\nint *p = &value;\nprintf(\"%d\\n\", square(*p));\n```\n\nPractice: Run Functions and methods, then try the Objects and structures sample. Change Student's mark and verify the output."
          ]
        ],
        "Which expression obtains the address of an int variable x?",
        [
          "*x",
          "x + 1",
          "&x"
        ],
        2
      ]
    ]
  ],
  [
    "C++ Programming",
    "Build C++ programs using standard streams, operators, control flow, containers, functions and object-oriented concepts.",
    "Beginner",
    [
      [
        "C++ fundamentals",
        [
          [
            "Your first C++ program",
            "C++ is a compiled general-purpose language. Include <iostream> to use standard streams. std::cout writes to standard output, and a program begins execution in main. Use '\\n' for a newline.\n\n```\n#include <iostream>\n\nint main() {\n    std::cout << \"Hello, world!\\n\";\n    return 0;\n}\n```\n\nPractice: Open Hello world in C++ Code Studio. Change the message and run it."
          ],
          [
            "Types, expressions and streams",
            "Use int for whole numbers, double for decimal computations and std::string for text. The >> operator extracts values from std::cin. The << operator sends values to std::cout. Integer division truncates toward zero.\n\n```\nint a, b;\nif (std::cin >> a >> b) {\n    std::cout << a + b << '\\n';\n}\n```\n\nPractice: Run Operators and input for 7 5. Change the expression to compute the product."
          ]
        ],
        "Which standard stream is used to read input?",
        [
          "std::cin",
          "std::cout",
          "std::endl"
        ],
        0
      ],
      [
        "Decisions and iteration",
        [
          [
            "If, else and comparisons",
            "Use comparisons such as ==, < and >= to form conditions. Logical operators && and || combine conditions. An else branch runs when the associated if condition is false.\n\n```\nif (n % 2 == 0) {\n    std::cout << \"Even\\n\";\n} else {\n    std::cout << \"Odd\\n\";\n}\n```\n\nPractice: Run Conditional statements with 13 and 8. Write an if statement that checks if n is positive."
          ],
          [
            "For and while loops",
            "A for loop is useful when the number of iterations is known. A while loop is useful when repetition depends on a condition. Range-based for loops visit the elements of an array or container.\n\n```\nint sum = 0;\nfor (int i = 1; i <= 5; ++i) {\n    sum += i;\n}\nstd::cout << sum << '\\n';\n```\n\nPractice: Use For loop to calculate the sum of 1 through 5. Expect 15."
          ]
        ],
        "Which operator tests equality?",
        [
          "=",
          "==",
          "++"
        ],
        1
      ],
      [
        "Containers and objects",
        [
          [
            "Arrays, vectors and strings",
            "Arrays contain elements accessed by a zero-based index. std::vector can change size with push_back and reports size() as its number of elements. std::string represents variable-length text. Include <vector> and <string> as needed.\n\n```\nstd::vector<int> marks = {75, 80, 95};\nint sum = 0;\nfor (int mark : marks) {\n    sum += mark;\n}\nstd::cout << sum << '\\n';\n```\n\nPractice: Run Arrays and lists. Replace the array with a vector and add another value."
          ],
          [
            "Functions and classes",
            "A function has parameters and a return type. Classes group data and behavior, with public and private access. A constructor initializes an object. A reference can give a function access to an existing object without copying it.\n\n```\nclass Student {\n    int mark;\npublic:\n    Student(int m) : mark(m) {}\n    int getMark() const { return mark; }\n};\n\n// In main:\nStudent s(90);\nstd::cout << s.getMark() << '\\n';\n```\n\nPractice: Run Objects and structures, then modify the Student class to print an additional field."
          ]
        ],
        "What initializes a new class object?",
        [
          "A comment",
          "A loop",
          "A constructor"
        ],
        2
      ]
    ]
  ],
  [
    "Java Programming",
    "Learn Java syntax, types, Scanner input, loops, arrays, methods and classes using an interactive Java compiler.",
    "Beginner",
    [
      [
        "Java fundamentals",
        [
          [
            "Your first Java program",
            "Java source is compiled to bytecode that runs on the Java Virtual Machine (JVM). A public class named Main must be saved as Main.java. The main method is the entry point. System.out.println prints text followed by a newline.\n\n```\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello, world!\");\n    }\n}\n```\n\nPractice: Open Hello world in Java Code Studio. Change the message, then run."
          ],
          [
            "Variables, operators and Scanner",
            "Java has primitive types such as int, double and boolean, plus reference types such as String. Import java.util.Scanner to read input. nextInt() reads an integer. For decimal division, ensure at least one operand is floating-point.\n\n```\nScanner in = new Scanner(System.in);\nint a = in.nextInt();\nint b = in.nextInt();\nSystem.out.println(a + b);\n```\n\nPractice: Run Operators and input with 7 5. Try another case with negative numbers."
          ]
        ],
        "What is the required filename for public class Main?",
        [
          "Main.java",
          "main.py",
          "main.c"
        ],
        0
      ],
      [
        "Control flow",
        [
          [
            "Conditions and boolean logic",
            "Java conditions must evaluate to boolean. Use == to compare primitive values, and equals for String content. if executes its block when its condition is true, and else provides the alternative.\n\n```\nif (n % 2 == 0) {\n    System.out.println(\"Even\");\n} else {\n    System.out.println(\"Odd\");\n}\n```\n\nPractice: Use Conditional statements with 13 and 8. Add a condition that detects a negative number."
          ],
          [
            "For, while and enhanced for",
            "A for loop contains initialization, condition and update expressions. while evaluates the condition before each iteration. Enhanced for loops iterate over array elements without explicit indices.\n\n```\nint sum = 0;\nfor (int i = 1; i <= 5; i++) {\n    sum += i;\n}\nSystem.out.println(sum);\n```\n\nPractice: Run For loop, then modify it to print the sum 15."
          ]
        ],
        "What type must an if condition evaluate to?",
        [
          "int",
          "boolean",
          "String"
        ],
        1
      ],
      [
        "Arrays, methods and classes",
        [
          [
            "Arrays and String operations",
            "A Java array has fixed length and zero-based indices. Use array.length to retrieve its length. A String is immutable; use length() for its character-unit count and equals to compare its contents.\n\n```\nint[] marks = {75, 80, 95};\nint sum = 0;\nfor (int mark : marks) {\n    sum += mark;\n}\nSystem.out.println(sum);\n```\n\nPractice: Try Arrays and lists. Add one element and predict the sum before running."
          ],
          [
            "Methods and object-oriented programming",
            "A method defines reusable behavior. A static method belongs to the class rather than an instance. Instance fields hold object state. Constructors initialize objects and encapsulation separates the implementation from callers.\n\n```\nstatic int square(int x) {\n    return x * x;\n}\n\n// In main:\nSystem.out.println(square(6));\n```\n\nPractice: Run Functions and methods and then Objects and structures. Add a field and initialize it in the constructor."
          ]
        ],
        "Which keyword declares a class-level method?",
        [
          "new",
          "return",
          "static"
        ],
        2
      ]
    ]
  ],
  [
    "Python Programming",
    "Practise Python syntax, variables, input, conditions, loops, lists, functions and classes in Python Code Studio.",
    "Beginner",
    [
      [
        "Python fundamentals",
        [
          [
            "Your first Python program",
            "Python executes source using a runtime. Use print() to display output. Statements do not need semicolons. Indentation defines code blocks, so keep spaces consistent. A single line can be a complete program.\n\n```\nprint(\"Hello, world!\")\n```\n\nPractice: Open Hello world in Python Code Studio. Change the message and run."
          ],
          [
            "Variables, types and input",
            "Assign values using =. Python infers types such as int, float and str from values. input() returns a string, so convert using int() when doing integer arithmetic. split() separates whitespace-delimited values.\n\n```\na, b = map(int, input().split())\nprint(a + b)\n```\n\nPractice: Run Operators and input for 7 5. Try 2 8 and check that the output is 10."
          ]
        ],
        "What type does input() return?",
        [
          "str",
          "int",
          "list"
        ],
        0
      ],
      [
        "Decisions and loops",
        [
          [
            "If, elif and else",
            "Follow if and elif conditions with a colon and indent their blocks. else handles the remaining cases. Use and, or and not to combine or negate conditions.\n\n```\nn = int(input())\nif n % 2 == 0:\n    print(\"Even\")\nelse:\n    print(\"Odd\")\n```\n\nPractice: Run Conditional statements for 13, 8 and 0."
          ],
          [
            "For, range and while",
            "A for loop iterates over values. range(1, 6) yields the numbers 1 to 5; the stop value is excluded. A while loop repeats while its condition is true and should update the relevant variables.\n\n```\ntotal = 0\nfor i in range(1, 6):\n    total += i\nprint(total)\n```\n\nPractice: Run For loop. Modify the example to calculate the sum of the first five positive integers (15)."
          ]
        ],
        "Which number is excluded from range(1, 6)?",
        [
          "1",
          "6",
          "5"
        ],
        1
      ],
      [
        "Collections and functions",
        [
          [
            "Lists, strings and dictionaries",
            "Lists are ordered, mutable collections. Access elements with zero-based indices and use append to add one. Strings are immutable sequences of characters. Dictionaries associate keys with values.\n\n```\nmarks = [75, 80, 95]\nmarks.append(100)\nprint(sum(marks))\n```\n\nPractice: Use Arrays and lists and append 100. Expect 350."
          ],
          [
            "Functions and classes",
            "Define reusable functions with def, parameters and return. A class groups attributes and methods. The __init__ method initializes an instance, and self refers to that instance.\n\n```\ndef square(x):\n    return x * x\n\nprint(square(6))\n```\n\nPractice: Run Functions and methods. Then try Objects and structures and add another attribute to Student."
          ]
        ],
        "Which keyword defines a function?",
        [
          "class",
          "return",
          "def"
        ],
        2
      ]
    ]
  ]
]
