import {programmingMaterialV1} from './programming-content-v1.mjs'

// Complete runnable examples, with inputs and predictable outputs. The original
// lesson IDs and quiz IDs are deliberately unchanged.
const c=body=>'#include <stdio.h>\n\nint main(void) {\n'+body.split('\n').map(l=>'    '+l).join('\n')+'\n    return 0;\n}'
const cpp=(body,headers='')=>'#include <iostream>\n'+headers+'\nint main() {\n'+body.split('\n').map(l=>'    '+l).join('\n')+'\n    return 0;\n}'
const java=(body,extra='',imports='')=>imports+'public class Main {\n'+extra+'    public static void main(String[] args) {\n'+body.split('\n').map(l=>'        '+l).join('\n')+'\n    }\n}'
const details=[
 [ // C
 ['Identify main, printf and the purpose of a compiler.',c('printf("Hello, world!\\n");'),'Hello, world!','Compile errors occur before your program runs; check missing semicolons and matching braces.','Print your name on one line and your branch on the next.','main returns an exit status; it does not print that status to the console.'],
 ['Declare an integer, read validated input and calculate a result.',c('int a, b;\nif (scanf("%d%d", &a, &b) != 2) {\n    puts("Enter two integers");\n    return 1;\n}\nprintf("%d\\n", a + b);'),'Input: 7 5\nOutput: 12','Use & with scanf for int variables. Integer division discards the fractional part; signed overflow is undefined.','Read 9 and 4 and print their difference (5). Test invalid input.','A variable has a declared type; int age = 20; initializes an integer named age.'],
 ['Use a comparison to decide whether a number is even.',c('int n;\nif (scanf("%d", &n) != 1) return 1;\nif (n % 2 == 0) {\n    puts("Even");\n} else {\n    puts("Odd");\n}'),'Input: 13\nOutput: Odd','Use == for equality, not =. Test zero and negative numbers, not just positive ones.','Try 8, 0 and -3. Predict Even, Even and Odd.','If n is divisible by 2, its remainder is 0.'],
 ['Trace a loop and maintain a running total.',c('int total = 0;\nfor (int i = 1; i <= 5; ++i) {\n    total += i;\n}\nprintf("%d\\n", total);'),'15','An uninitialized local accumulator has an indeterminate value. Always initialize it to 0.','Sum 1 through 10 (55); rewrite using while.','The loop has five iterations; total changes to 1, 3, 6, 10, 15.'],
 ['Index arrays safely and obtain their length.',c('int marks[] = {75, 80, 95};\nint total = 0;\nsize_t count = sizeof marks / sizeof marks[0];\nfor (size_t i = 0; i < count; ++i) {\n    total += marks[i];\n}\nprintf("%d\\n", total);'),'250','The final valid index is count - 1. The sizeof technique works for an actual array, not a pointer parameter.','Add 100 and predict the new sum (350).','A C string ends with a null character; char name[] = "Ada"; needs four bytes.'],
 ['Create a function and use a pointer to a valid object.',' #include <stdio.h>\n\nint square(int x) { return x * x; }\n\nint main(void) {\n    int value = 6;\n    int *p = &value;\n    printf("%d\\n", square(*p));\n    return 0;\n}'.trim(),'36','A pointer is not the value itself. Never dereference NULL, an uninitialized pointer or a pointer to an expired local object.','Try value = 9 (81); define a struct Student with an int mark field.','The & operator obtains an address; *p accesses the pointed-to int.']
 ],
 [ // C++
 ['Identify main and the output stream.',cpp('std::cout << "Hello, world!\\n";'),'Hello, world!','Include iostream and qualify cout with std::. A newline is not the same as the literal letters backslash and n.','Print a short introduction on two lines.','The compiler translates your source before the resulting executable runs.'],
 ['Use types and stream extraction.',cpp('int a, b;\nif (!(std::cin >> a >> b)) {\n    std::cerr << "Enter two integers\\n";\n    return 1;\n}\nstd::cout << a + b << \'\\n\';'),'Input: 7 5\nOutput: 12','Check whether extraction succeeded. Use double for fractional division; int division truncates toward zero.','Calculate the product of 7 and 5 (35), then try decimals using double.','int score = 90; stores an integer. std::string stores text and requires the string header.'],
 ['Choose a branch based on a Boolean expression.',cpp('int n;\nif (!(std::cin >> n)) return 1;\nif (n % 2 == 0) {\n    std::cout << "Even\\n";\n} else {\n    std::cout << "Odd\\n";\n}'),'Input: 8\nOutput: Even','Use == for comparison. && requires both conditions to be true; || requires at least one.','Classify an integer as negative, zero or positive. Test -2, 0, 3.','An else belongs to the nearest unmatched if; braces make this clear.'],
 ['Use for and while to repeat bounded work.',cpp('int total = 0;\nfor (int i = 1; i <= 5; ++i) {\n    total += i;\n}\nstd::cout << total << \'\\n\';'),'15','Avoid off-by-one errors. If i starts at 1, i <= 5 includes 5.','Compute the sum of 1 through 10 (55).','++i increases i by 1 after each loop body.'],
 ['Use std::vector and a range-based loop.',cpp('std::vector<int> marks = {75, 80, 95};\nmarks.push_back(100);\nint total = 0;\nfor (int mark : marks) {\n    total += mark;\n}\nstd::cout << total << \'\\n\';','#include <vector>\n'),'350','Use a vector when size may grow. Do not read v[v.size()]; use at() for bounds-checked indexed access.','Remove the 100 and check the sum (250); append 50 instead (300).','A vector owns a growable sequence of same-type elements.'],
 ['Encapsulate a mark in a class and initialize an object.','#include <iostream>\n\nclass Student {\n    int mark;\npublic:\n    explicit Student(int m) : mark(m) {}\n    int getMark() const { return mark; }\n};\n\nint main() {\n    Student s(90);\n    std::cout << s.getMark() << \'\\n\';\n}','90','End the class definition with a semicolon. Do not expose private data unnecessarily.','Create a second Student with mark 85 and display both marks.','A class is a type; s is an object. A constructor initializes the fields.']
 ],
 [ // Java
 ['Recognize the JVM, main method and public class filename.',java('System.out.println("Hello, world!");'),'Hello, world!','Save public class Main as Main.java. Java distinguishes uppercase and lowercase letters.','Print your name, then print your branch using a second println.','Java compiles source into bytecode; a compatible JVM runs it.'],
 ['Read typed input, initialize variables and evaluate an expression.',java('Scanner in = new Scanner(System.in);\nif (!in.hasNextInt()) return;\nint a = in.nextInt();\nif (!in.hasNextInt()) return;\nint b = in.nextInt();\nSystem.out.println(a + b);','','import java.util.Scanner;\n\n'),'Input: 7 5\nOutput: 12','For decimals use double. Do not use nextInt() on arbitrary text without validation.','Calculate the difference for 20 8 (12), then test -3 7 (4 for addition).','A variable declared int age = 20; can hold int values; String name = "Ada"; holds a String reference.'],
 ['Express branching using true/false conditions.',java('int n = 13;\nif (n % 2 == 0) {\n    System.out.println("Even");\n} else {\n    System.out.println("Odd");\n}'),'Odd','Use .equals() to compare String contents; == on references compares identity.','Change n to 8, 0 and -3. Verify Even, Even, Odd.','Java requires a Boolean expression in if; if (n) is invalid for an int.'],
 ['Trace initialized counters and loop bounds.',java('int total = 0;\nfor (int i = 1; i <= 5; i++) {\n    total += i;\n}\nSystem.out.println(total);'),'15','A missing loop update can cause an infinite loop. Keep the accumulator outside the loop.','Add up the first ten positive integers (55) with while.','An enhanced for loop can visit each element of an array without indexing.'],
 ['Traverse arrays and understand String immutability.',java('int[] marks = {75, 80, 95};\nint total = 0;\nfor (int mark : marks) {\n    total += mark;\n}\nSystem.out.println(total);'),'250','Arrays are fixed-length; marks[marks.length] throws an exception. Use .length for arrays and .length() for String.','Add 100 at initialization, then predict the total (350).','String operations such as concatenation produce a String rather than modifying the original.'],
 ['Define a method and construct an object.',java('Student s = new Student(6);\nSystem.out.println(square(s.mark));','    static int square(int x) { return x * x; }\n    static class Student {\n        final int mark;\n        Student(int mark) { this.mark = mark; }\n    }\n'),'36','A static method does not have an instance this. A constructor has no return type.','Construct Student(9) and verify 81. Add a name field and initialize it.','Parameters are inputs; return provides a result to the caller.']
 ],
 [ // Python
 ['Run a Python script and read its output.','print("Hello, world!")','Hello, world!','Python is case-sensitive: Print is not print. Avoid mixing tabs and spaces in an indented block.','Print your name, then your course name.','Python runs the script with a runtime; print displays a value.'],
 ['Assign names to values and convert input before arithmetic.','age = 20\nname = "Ada"\nprint(name, age)\na, b = map(int, input().split())\nprint(a + b)','Input: 7 5\nOutput:\nAda 20\n12','input() returns text. Adding "7" and "5" joins them to "75"; convert to integers for arithmetic. Invalid input can raise ValueError.','Set age = 21 and enter 2 8. Predict Ada 21 and 10.','A Python variable is a name referring to an object. No explicit type declaration is required; age = 20 binds the name age to an integer.'],
 ['Apply indentation, comparisons and logical conditions.','n = int(input())\nif n % 2 == 0:\n    print("Even")\nelse:\n    print("Odd")','Input: 13\nOutput: Odd','Include the colon and indent each block. Use == to compare.','Test 8, 0 and -3, then add an elif for negative input.','A condition is evaluated for truth; the matching branch runs.'],
 ['Iterate over a range and accumulate a total.','total = 0\nfor i in range(1, 6):\n    total += i\nprint(total)','15','range excludes its stop value, so range(1, 5) stops at 4. Indent the loop body, not the final print.','Change the range to sum 1 through 10 (55), then try while.','range(1, 6) provides 1, 2, 3, 4, 5 in order.'],
 ['Add list elements and use a dictionary for named values.','marks = [75, 80, 95]\nmarks.append(100)\nstudent = {"name": "Ada", "total": sum(marks)}\nprint(student["name"], student["total"])','Ada 350','list indices start at 0; list[4] is invalid for four items. Strings are immutable. Dictionary keys must exist when using brackets.','Change the last mark to 50. Expect Ada 300.','A list is mutable and ordered; a dictionary maps keys to values.'],
 ['Write a reusable function and initialize a class instance.','def square(x):\n    return x * x\n\nclass Student:\n    def __init__(self, mark):\n        self.mark = mark\n\nstudent = Student(6)\nprint(square(student.mark))','36','Use return when a caller needs a result; print only displays it. Use self.mark for instance state.','Use Student(9) and predict 81; add a name attribute.','The class defines behavior and data; student is an instance with its own mark.']
 ]
]
export const programmingMaterial=programmingMaterialV1.map(([title,description,level,modules],ci)=>[
 title,description,level,modules.map(([moduleTitle,lessons,...quiz],mi)=>[
 moduleTitle,lessons.map(([lessonTitle,old],li)=>{
  const [objective,code,output,mistake,practice,takeaway]=details[ci][mi*2+li]
  // Keep the core explanation, then build a more useful standalone lesson.
  const explanation=old.split('\n\n')[0]
  return [lessonTitle,[
   'Learning objective: '+objective,
   'Concept: '+explanation,
   'Worked example: Copy this complete program into Code Studio and run it. '+(ci===2?'Use Main.java.':''),
   '```\n'+code+'\n```',
   'Expected output:\n'+output,
   'Common mistakes: '+mistake,
   'Practice: '+practice,
   'Key takeaway: '+takeaway
  ].join('\n\n')]
 }),...quiz])
])
