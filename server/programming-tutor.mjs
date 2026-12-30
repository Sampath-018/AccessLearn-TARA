// A small, deterministic programming glossary. This is not a generative model.
// The examples are authored notes, not excerpts from an arbitrary ranked course.
const languages=[
 ['cpp',/\b(?:c\s*\+\s*\+|c\s+plus\s+plus|cpp)(?!\w)/i],
 ['python',/\bpython\b/i],['java',/\bjava\b/i],
 ['c',/\b(?:c programming|language c|in c|c language|c variable|c array|c pointer|c function|c loop|c data type|c string)\b|(?:^|\b)(?:what is |what about |how about |define |explain |and |in )?c[?.! ]*$/i]
]
const languageIn=q=>languages.find(([,pattern])=>pattern.test(q))?.[0]
const labels={python:'Python',c:'C',cpp:'C++',java:'Java'}
const topics=[
 ['variables',/\b(?:variables?|assignment|declare|declaration|assign|reassign|initializ(?:e|ation|ing))\b/i],
 ['types',/\b(?:data types?|primitive types?|type conversion|type casting|integers?|floats?|boolean)\b/i],
 ['io',/\b(?:input|output|print|printf|scanf|scanner|cout|cin)\b/i],
 ['conditions',/\b(?:conditions?|conditional|if statement|if else|if elif|branching|comparisons?)\b/i],
 ['loops',/\b(?:loops?|iteration|for loop|while loop|range function)\b/i],
 ['collections',/\b(?:arrays?|lists?|vectors?|dictionar(?:y|ies))\b/i],
 ['strings',/\bstrings?\b/i],
 ['functions',/\b(?:functions?|methods?|parameters?|arguments?|return value)\b/i],
 ['pointers',/\b(?:pointers?|dereferenc(?:e|ing)|memory address)\b/i],
 ['objects',/\b(?:class(?:es)?|objects?|oop|object oriented|constructors?)\b/i],
 ['recursion',/\brecurs(?:ion|ive)\b/i],
 ['exceptions',/\b(?:exceptions?|try catch|try except|error handling)\b/i],
 ['compiler',/\b(?:compilers?|compilation|interpreters?|runtime|bytecode|jvm)\b/i]
]
const topicIn=q=>topics.find(([,pattern])=>pattern.test(q))?.[0]
// Each entry is [definition, short example, explanation].
const notes={
 variables:{
  python:['A Python variable is a name that refers to a value (an object). You create it with an assignment using =; you do not have to declare its type first.','age = 20\nprint(age)','This binds the name age to the integer 20. The output is 20. You can later write age = 21 to refer to a different value.'],
  c:['A C variable is a named object with a declared type that stores a value.','int age = 20;\nprintf("%d\\n", age);','Inside main, this declares and initializes an int named age, then prints 20. Initialize local variables before reading them.'],
  cpp:['A C++ variable is a named object or reference with a type. A declaration can initialize it with a value.','int age = 20;\nstd::cout << age << \'\\n\';','Inside main, this declares an integer named age and prints 20. The type determines which operations are valid.'],
  java:['A Java variable is a named storage location with a declared type. Primitive variables hold values; reference variables hold references to objects.','int age = 20;\nSystem.out.println(age);','Inside main, this declares and initializes an int named age and prints 20. You can assign age = 21 later.']
 },
 types:{
  python:['Python values have types such as int (whole numbers), float (decimal approximations), str (text), and bool (True or False). Names can refer to objects of different types over time.','age = 20\nprice = 4.5\nname = "Ada"\nprint(type(age).__name__)','The output is int. Use int("20") to convert suitable numeric text to an integer.'],
  c:['C has types such as int for integers, double for floating-point values and char for characters. The declaration determines the type.','int age = 20;\ndouble price = 4.5;\nchar grade = \'A\';','These declarations initialize three different typed objects. Use a matching printf format for each type.'],
  cpp:['C++ has built-in types such as int, double, char and bool, and library types such as std::string.','int age = 20;\ndouble price = 4.5;\nbool passed = true;','Each object has a type. auto can deduce a type from an initializer.'],
  java:['Java has primitive types such as int, double, char and boolean, plus reference types such as String and arrays.','int age = 20;\ndouble price = 4.5;\nString name = "Ada";','int stores a whole number; double stores a floating-point approximation; String refers to text.']
 },
 io:{
  python:['Use input() to read a line of text from standard input and print() to write output.','n = int(input())\nprint(n * 2)','Input 7 gives output 14. int() converts text to an integer; invalid numeric text raises ValueError.'],
  c:['Use printf for formatted output and scanf for formatted input, from stdio.h.','int n;\nif (scanf("%d", &n) == 1) printf("%d\\n", n * 2);','Input 7 produces 14. The address operator & lets scanf store a result; the return value confirms a successful conversion.'],
  cpp:['Use std::cin and std::cout from iostream to read and write standard streams.','int n;\nif (std::cin >> n) std::cout << n * 2;','Input 7 produces 14. Check extraction success before using n.'],
  java:['Use Scanner from java.util for simple input and System.out.println for output.','Scanner in = new Scanner(System.in);\nif (in.hasNextInt()) System.out.println(in.nextInt() * 2);','Input 7 produces 14. Place this inside main and import java.util.Scanner.']
 },
 conditions:{
  python:['An if statement executes its indented block if its condition is true. elif tests another condition, and else handles the remaining cases.','n = 7\nif n % 2 == 0:\n    print("Even")\nelse:\n    print("Odd")','The output is Odd, because 7 divided by 2 has remainder 1.'],
  c:['An if statement chooses a branch based on whether its condition is nonzero. else runs when it is zero.','if (7 % 2 == 0) puts("Even");\nelse puts("Odd");','Output: Odd. Use == for comparison rather than =.'],
  cpp:['An if statement runs a block when a condition is true; else is the alternative.','if (7 % 2 == 0) std::cout << "Even";\nelse std::cout << "Odd";','Output: Odd. Use == for comparison.'],
  java:['An if statement runs a block when its Boolean condition is true; else handles false.','if (7 % 2 == 0) System.out.println("Even");\nelse System.out.println("Odd");','The output is Odd. Java requires a boolean condition.']
 },
 loops:{
  python:['A loop repeats a block of code. for iterates over values; while repeats while a condition is true.','for i in range(1, 4):\n    print(i)','Output: 1, 2, 3 on separate lines. The stop value 4 is excluded.'],
  c:['A loop repeats code. for typically initializes a counter, tests a condition and updates the counter; while tests a condition before each iteration.','for (int i = 1; i <= 3; ++i) printf("%d\\n", i);','Output: 1, 2, 3 on separate lines.'],
  cpp:['A loop repeats work. for is useful for a bounded count; while is useful when repetition depends on a condition.','for (int i = 1; i <= 3; ++i) std::cout << i << \'\\n\';','Output: 1, 2, 3 on separate lines.'],
  java:['Loops repeat code. A for loop has initialization, a condition and an update; while repeats as long as its condition is true.','for (int i = 1; i <= 3; i++) System.out.println(i);','Output: 1, 2, 3 on separate lines.']
 },
 collections:{
  python:['A list is an ordered, mutable collection. A dictionary maps keys to values.','marks = [80, 90]\nmarks.append(100)\nprint(marks[0])','Output: 80. Index 0 is the first element, and append adds to the end.'],
  c:['An array is a fixed-length sequence of objects of the same element type.','int marks[] = {80, 90};\nprintf("%d\\n", marks[0]);','Output: 80. The valid indices are 0 and 1; accessing marks[2] is out of bounds.'],
  cpp:['An array has a fixed size; std::vector is a growable container of same-type elements.','std::vector<int> marks{80, 90};\nmarks.push_back(100);\nstd::cout << marks[0];','Output: 80. Include <vector>; keep indices within the container size.'],
  java:['An array is a fixed-length indexed collection of same-type elements. ArrayList is a growable collection.','int[] marks = {80, 90};\nSystem.out.println(marks[0]);','Output: 80. The length is marks.length; valid indices are 0 and 1.']
 },
 strings:{
  python:['A string (str) is an immutable sequence used to represent text.','name = "Ada"\nprint(len(name))','Output: 3. String operations create new values rather than changing existing strings.'],
  c:['A C string is a character sequence terminated by a null character.','char name[] = "Ada";\nprintf("%s\\n", name);','Output: Ada. The array needs four bytes including its terminator.'],
  cpp:['std::string is a library type for text. Unlike a fixed C character array, it manages its size and supports operations such as concatenation.','std::string name = "Ada";\nstd::cout << name.size();','Output: 3. Include <string>.'],
  java:['A String is an immutable object representing text.','String name = "Ada";\nSystem.out.println(name.length());','Output: 3. Use equals() to compare contents; == compares references.']
 },
 functions:{
  python:['A function groups reusable logic, optionally accepts parameters, and can return a value. Use def to define one.','def square(x):\n    return x * x\nprint(square(6))','Output: 36. The argument 6 is bound to parameter x.'],
  c:['A function groups reusable logic with parameters and a return type.','int square(int x) { return x * x; }','Define it outside main and call square(6) to obtain 36.'],
  cpp:['A function groups reusable code with typed parameters and usually a return type.','int square(int x) { return x * x; }','Calling square(6) returns 36. Define it before use or provide a declaration.'],
  java:['A method is reusable behavior declared inside a class. A static method belongs to the class rather than an instance.','static int square(int x) { return x * x; }','Add it inside class Main, outside main. Calling square(6) returns 36.']
 },
 pointers:{
  c:['A pointer stores an address of an object or function (or a null pointer value). Use & to obtain an object address and * to dereference a valid pointer.','int x = 20;\nint *p = &x;\nprintf("%d\\n", *p);','Output: 20. Never dereference an invalid or null pointer.'],
  cpp:['A pointer can store the address of an object or function. & obtains an address; * accesses the object through a valid pointer.','int x = 20;\nint *p = &x;\nstd::cout << *p;','Output: 20. Prefer references or ownership-managing smart pointers when appropriate.'],
  python:['Python names refer to objects, but ordinary Python does not expose C-style pointers or pointer arithmetic.','a = [20]\nb = a\nb[0] = 30\nprint(a[0])','Output: 30. Both names refer to the same list.'],
  java:['Java references allow access to objects without exposing C-style pointer arithmetic.','int[] a = {20};\nint[] b = a;\nb[0] = 30;\nSystem.out.println(a[0]);','Output: 30. Both variables refer to the same array.']
 },
 objects:{
  python:['A class defines attributes and methods for its instances. An object is an instance of a class. __init__ initializes instance state.','class Student:\n    def __init__(self, name):\n        self.name = name\ns = Student("Ada")\nprint(s.name)','Output: Ada. self refers to the current instance.'],
  c:['C does not have built-in classes. A struct groups related fields, and functions can operate on structures.','struct Student { int mark; };\nstruct Student s = {90};\nprintf("%d\\n", s.mark);','Output: 90. The dot operator accesses a structure field.'],
  cpp:['A class defines a type with data and behavior; an object is an instance. Constructors initialize objects.','class Student { public: int mark = 90; };\nStudent s;\nstd::cout << s.mark;','Output: 90. In larger programs, keep implementation details private.'],
  java:['A class defines fields and methods for objects. Constructors initialize instances.','static class Student { int mark = 90; }','Define this nested class in Main. In main, new Student().mark evaluates to 90.']
 },
 recursion:{
  any:['Recursion is when a function or method calls itself to solve a smaller instance of a problem. It needs a base case that stops further calls.','factorial(3) = 3 × factorial(2) = 3 × 2 × factorial(1)','If factorial(1) returns 1, the result is 6. Without a stopping condition, calls can exhaust the stack.']
 },
 exceptions:{
  python:['An exception reports a problem during execution. try and except let you handle expected errors.','try:\n    n = int("bad")\nexcept ValueError:\n    print("Invalid number")','Output: Invalid number. Catch specific exceptions rather than hiding every error.'],
  java:['An exception signals an unusual condition during execution. try and catch can handle a matching exception.','try { Integer.parseInt("bad"); }\ncatch (NumberFormatException e) { System.out.println("Invalid number"); }','Output: Invalid number. Catch only errors you can handle.'],
  cpp:['C++ supports exception handling with try, throw and catch. Exceptions signal failure to callers.','try { throw 1; }\ncatch (int code) { std::cout << code; }','Output: 1. In actual applications, use meaningful standard exception types.'],
  c:['C does not have built-in try/catch exceptions. Check function return values and report errors explicitly.','int n;\nif (scanf("%d", &n) != 1) puts("Invalid integer");','Invalid numeric input produces Invalid integer.']
 },
 compiler:{any:['A compiler translates a program into another representation, such as machine code or bytecode. A runtime executes the program. Some environments combine compilation and interpretation.','C/C++: source to native executable. Java: source to JVM bytecode. Python: typically bytecode executed by a Python runtime.','Syntax errors, execution errors and incorrect results are different problems. Code Studio shows the compiler or runtime output.']}
}
const generic={
 variables:['A variable is a name associated with a value. Different languages handle types and storage differently.','Python: age = 20. C, C++ and Java: int age = 20;','The name age helps you refer to the value later. Which language would you like to practise?'],
 types:['A data type describes the kind of value and operations it supports.','Integers represent whole numbers; strings represent text.','Python uses dynamically typed objects; C, C++ and Java use static typing.'],
 loops:['A loop repeats a block of code while a condition holds or for a sequence of items.','A counter can repeat from 1 to 3.','Which language should I use for a code example?'],
 functions:['A function is reusable code that can accept arguments and return a result.','square(6) returns 36.','Which language would you like to use?']
}
const follow=/^(?:(?:okay|ok|yes|please|now)[, ]+)*(?:(?:(?:can you )?(?:give|show|provide)(?: me)? )?(?:(?:an?|one|another|a different) )?example(?: of (?:it|that|this))?|explain (?:it |that |this )?(?:more )?(?:simply|in simple words|in more detail)|explain (?:it|that|this)|simplify (?:it|that|this)|why(?: is that| does it work)?|how does (?:it|that|this) work|tell me more|more simply|more detail|another one)[?.! ]*$/i
const switchLanguage=/^(?:(?:okay|ok|please|now)[, ]+)*(?:(?:what about|how about|and in|and|in)\s+)?(?:python|java|c(?:\s*\+\s*\+|\s+plus\s+plus)?|cpp)(?: programming(?: language)?| language)?[?.! ]*$/i
const standaloneTopic=/^(?:(?:what (?:is|are)|what's|define|explain|tell me about)\s+)?(?:(?:a|an|the)\s+)?(?:programming\s+)?(?:variables?|assignments?|data types?|primitive types?|type conversion|type casting|integers?|floats?|boolean|input(?: and output)?|output|conditions?|conditional statements?|if(?: statement| else)?|loops?|for loop|while loop|arrays?|lists?|vectors?|dictionar(?:y|ies)|strings?|functions?|methods?|parameters?|arguments?|pointers?|classes|class|objects?|oop|constructors?|recursion|exceptions?|compilers?|interpreters?|runtime|bytecode|jvm)(?: in programming)?[?.! ]*$/i
export function programmingNote(question,history=[]){
 const q=question.trim()
 const lang=languageIn(q),topic=topicIn(q)
 // A glossary cannot execute arbitrary code or calculate a program's result.
 if(/\b(?:what (?:is|will be) (?:the )?(?:output|result)|predict (?:the )?output|trace (?:the |this )?code|calculate|evaluate (?:this|the)|debug|fix my|error in my|write a program|compare|difference)\b/i.test(q))return null
 const contextual=follow.test(q)||!!lang&&switchLanguage.test(q)
 if(!lang&&!contextual&&!standaloneTopic.test(q))return null
 let priorLanguage,priorTopic
 if(contextual||topic&&!lang&&standaloneTopic.test(q)){
  for(const exchange of [...history].reverse()){
   const previous=exchange.question||''
   priorLanguage??=languageIn(previous)
   priorTopic??=topicIn(previous)
   if(priorLanguage&&priorTopic)break
  }
 }
 const key=topic||(contextual?priorTopic:undefined)
 const selected=lang||(topic||contextual?priorLanguage:undefined)
 if(!key){
  if(lang&&/^(?:what is|what's|define|explain|tell me about)\s+/i.test(q)){
   const intros={python:'Python is a general-purpose, dynamically typed programming language with readable indentation-based syntax. It is used in automation, web development, data science and many other areas.',c:'C is a general-purpose compiled language commonly used for systems programming, embedded software and low-level work.',cpp:'C++ is a general-purpose compiled language that supports procedural, object-oriented and generic programming.',java:'Java is a statically typed language typically compiled to bytecode that runs on a Java Virtual Machine.'}
   if(/^(?:what is|what's|define|explain|tell me about)\s+(?:the\s+)?(?:python|java|c(?:\+\+)?)(?: programming(?: language)?| language)?[?.! ]*$/i.test(q))return intros[lang]
  }
  return null
 }
 // Avoid pretending to analyse supplied source, specific errors or comparisons.
 if(/\b(?:compare|difference|debug|fix my|debug my|error in my|why (?:does|is) (?:my|this code)|write a program)\b/i.test(q))return null
 const entry=notes[key]?.[selected]||notes[key]?.any||generic[key]
 if(!entry)return 'I can explain '+key+' with a step-by-step example. Which language: Python, C, C++ or Java?'
 const [definition,example,explanation]=entry
  if(contextual&&/\b(?:another|different)\b/i.test(q)&&key==='variables'&&selected){
  const other={python:'score = 95\nprint(score)',c:'int score = 95;\nprintf("%d\\n", score);',cpp:'int score = 95;\nstd::cout << score;',java:'int score = 95;\nSystem.out.println(score);'}
  return 'Another example in '+labels[selected]+':\n'+other[selected]+'\n\nThe variable score refers to or stores the number 95. The output is 95.'
 }
 if(contextual&&/\b(?:simply|simpler|simple words)\b/i.test(q)&&key==='variables')return 'Think of a variable as a label for a value. '+(selected==='python'?'In Python, age = 20 gives the value 20 the name age.':selected?'In '+labels[selected]+', int age = 20; gives the integer 20 the variable name age.':'For example, age can represent the number 20.')+' When you use age later, you can retrieve its value.'
 if(contextual&&/\b(?:another|give|show|example)\b/i.test(q))return 'Example'+(selected?' in '+labels[selected]:'')+':\n'+example+'\n\n'+explanation
 return definition+'\n\nExample'+(selected?' in '+labels[selected]:'')+':\n'+example+'\n\n'+explanation
}
