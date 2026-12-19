---
layout: post
part: 3
category: Compiler
title: "Semantic Analysis"
excerpt: "In this part we describe the checks which the compiler makes on types, shapes, names and control flow, and the diagnostics which they produce."
---

* TOC
{:toc}

A program may satisfy the grammar described in
[Part 2]({{ '/syntax-analysis/' | relative_url }}) and still be meaningless. It may use a name which
has not been declared, add a string to a matrix or multiply two matrices whose shapes do not fit.
A grammar cannot detect errors of this kind, because it considers only the names of the tokens and
their order. They are detected by **semantic analysis**[^aho]. In this part we describe the checks which the compiler makes and explain
the reasons for them.

## Attribute grammars

To check the meaning of a program, information has to be passed between the parts of the grammar.
The standard method for this is to associate **attributes** with the symbols of the grammar[^knuth].
An attribute is said to be **synthesized** if it is passed from a nonterminal to its parent, as the
type of an expression is, since it is determined by the types of the parts of the expression. An
attribute is said to be **inherited** if it is passed to a nonterminal from its parent or its
siblings. For example, a `case` label needs to be given the type of the value with which it will be
compared.

![The type of an expression is determined by the types of its parts.]({{ '/images/semantics/attributes.svg' | relative_url }})

*Figure 3.1: The type of an expression is determined by the types of its parts.*
{: .caption}

An inherited attribute in the scheme of OctaC depends only on the attributes of the parent and of
the symbols to its left. A scheme with this property is called
**L-attributed**, and all of its attributes can be evaluated in a single pass from left to right. A
recursive descent parser already makes such a pass, so that inherited attributes can be passed as
parameters of its functions and synthesized attributes can be returned by them. Attributes alone are not sufficient, however, because a name which is used in one place is
declared in another. The checker therefore also maintains a symbol table, a record of the functions which have been defined,
the function which is being read, and the loops and `caseof` statements which enclose the current
statement.

## Types

The types of OctaC are the scalar types `bool`, `i16`, `i32`, `i64`, `f16`, `f32` and `f64`, the type
`string`, and the array types `vector<s, n>` and `matrix<s, r, c>`, where `s` is a scalar type. The
numbers `n`, `r` and `c` are the length of a vector and the numbers of rows and columns of a matrix.
They are called the sizes of the array type, and each of them is an integer between 1 and
$2^{31} - 1$. A variable may omit the sizes of its array type, in which case they are taken from its
initial value, so that `vector<i32> v = [1, 2, 3];` declares a vector of three elements. A parameter
or a return type states the sizes of its array type. There is also an **error type**, which
cannot be written in a program and is discussed at the end of this part.

The type of a literal is determined by its form. An integer literal has type `i32` if its value
fits in that type and `i64` otherwise, and a floating-point literal has type `f64`. A list of
numbers is a vector, and a list of vectors of equal length is a matrix, whose element type is the
common type of the elements.

### Common types

The two operands of an arithmetic operator may have different types, so it is necessary to define the type in which the operation is carried
out. An operand of type `i16` is first converted to
`i32`, and the common type is then the later of the two types in the order shown below.

![The order of the number types.]({{ '/images/semantics/widening.svg' | relative_url }})

*Figure 3.2: The order of the number types.*
{: .caption}

Every floating-point type comes after every integer type in this order, so
that the sum of an `i64` and an `f16` has type `f16`.

### Operator result types

Because shapes are part of types, the rules for matrix operators can be stated as type rules. A
matrix product is accepted if the number of columns of the left operand equals the number of rows
of the right operand, as described in [the introduction]({{ '/' | relative_url }}), and the result
has the rows of the first and the columns of the second.

| Operator | Operands | Result |
|:--|:--|:--|
| `+` `-` | two numbers | their common type |
| `+` `-` | two vectors or two matrices of one shape | that shape |
| `+` | two strings | a string |
| `.*` `./` | two vectors or two matrices of one shape | that shape |
| `*` | a number and an array, in either order | the shape of the array |
| `*` | $r \times k$ matrix and $k \times c$ matrix | $r \times c$ matrix |
| `*` | $r \times k$ matrix and vector of $k$ | vector of $r$ |
| `/` | a number or an array, divided by a number | the shape of the left operand |
| `%` | two integers | their common type |
| `<` `>` `<=` `>=` | two numbers or two strings | `bool` |
| `is` `is not` | two numbers, two strings or two `bool` | `bool` |
| `and` `or` `not` | `bool` | `bool` |
| unary `+` `-` | a number or an array of numbers | the operand, with `i16` scalars widened |
| `'` | $r \times c$ matrix | $c \times r$ matrix |
| `[ ]` | vector, integer index | an element |
| `[ ]` | matrix, integer index | a row |

Any combination of operands which is not listed in this table is an error. In particular, there is
no `*` between two vectors, a vector cannot appear on the left of a matrix, a number cannot be added
to an array and arrays cannot be compared. The type `bool` is not a number, so that `true + 1` is
also an error. A compound assignment `x op= e` is checked in the same way as `x = x op e`.

## Implicit conversions

A value may need to be converted to a different type when it initializes a variable, is assigned,
is passed as an argument or is returned, and when it is used as a bound of a loop or as a case
label. Numbers can be converted to other number types, arrays can be converted to arrays of the
same shape and `bool` can only be converted to `bool`.

Some conversions can lose information, and there are two obvious ways to treat them. One is to
reject them, which would require a way of writing explicit conversions, and the language does not
have one. The other is to accept them silently, which would hide errors. OctaC therefore accepts them
and gives a warning:

| From | To | Warning |
|:--|:--|:--|
| a float | an integer | truncates |
| an integer | a narrower integer | may truncate |
| a wider float | a narrower float | may lose precision |
| `i16` | `f16` | may lose precision |
| `i32` | `f16` or `f32` | may lose precision |
| `i64` | any float | may lose precision |

For example:

```octac
function main() -> i32 {
    i64 big = 100000;
    i16 narrow = big;    // warning: i64 to i16 may truncate
    i32 whole = 2.5;     // warning: the fraction does not fit
    f64 wide = big;      // warning: an i64 may lose precision in an f64
    return 0;
}
```

### Constants

A rule which depended only on types would give a warning for `i16 s = 7;`, because the literal `7`
has type `i32`. Such a warning would not be useful, because the value is known and it fits in
`i16`. A **constant** is therefore judged by its value, and a warning is given for
`i16 s = 40000;` but not for `i16 s = 7;`. Arithmetic on two constants is carried out by the
compiler. Integer arithmetic is carried out with 128 bits, so that an overflow can be reported with
its exact value, and division by a constant zero produces a warning. The same values are used to
detect two `case` labels which are equal.

## Scopes

A function body, a block in braces, a `for` statement and each arm of a `caseof` statement open a
**scope**. The symbol table is a stack of scopes, and a name is looked up first in the innermost
scope and then in the enclosing scopes, so that a declaration in an inner scope hides one with the
same name in an outer scope.

![Lookup of two names at the marked line.]({{ '/images/semantics/scopes.svg' | relative_url }})

*Figure 3.3: Lookup of two names at the marked line.*
{: .caption}

A name may be declared only once in a given scope. The parameters of a function belong to the same
scope as its body, so that a local variable cannot have the same name as a parameter. A variable is
added to the table after its initial value has been checked, and therefore the initial value cannot
refer to it. Variables and functions share one set of names.

The requirement that the program is read in a single pass has a visible consequence for functions.
A function is added to the table after its header has been read and before its body, so that it can
call itself. It cannot, however, call a function which is defined later in the file, which means
that two functions cannot call each other. A program should also define a function
`function main() -> i32` without parameters, and this function may not be called.

## Control flow

There are two questions about the flow of control which the checker answers: whether a function
contains statements which can never be executed, and whether the end of a function can be reached
without a `return`. To answer them, it records for each statement its **outcomes**, i.e., the ways
in which control can leave the statement. There are four possible outcomes:

- `next`, meaning that control moves on to the next statement
- `return`, meaning that control leaves the function
- `break`, meaning that control leaves the innermost enclosing loop or `caseof` statement
- `continue`, meaning that the current iteration of the innermost enclosing loop ends

The outcomes of compound statements are determined by those of their parts:

| Construct | Outcomes |
|:--|:--|
| a sequence | the second statement counts only if the first has the outcome `next` |
| `if` without `else` | outcomes of the branches and the outcome `next` |
| `until`, `for` | the outcome `next`, and `return` if the body has `return` |
| `do ... until` | the outcome `return` if the body has `return`, and `next` if the body has any of `next`, `break` and `continue` |
| `caseof` | outcomes of the arms with `break` replaced by `next`, and `next` if there is no `default` |

A statement which control cannot reach is reported as unreachable, and one warning is given for a
sequence of such statements. A warning is also given if the end of a function can be reached, and
in that case the function returns the zero value of its return type. The function `main` is an
exception, and returns 0 without a warning. The analysis considers the structure of statements and
not the values of conditions, so that `until (false)` is treated in the same way as any other loop.

## Diagnostics

A single mistake can easily cause many messages. Suppose that `count` has not been declared, and
that it appears in `i32 total = count + 1;`. A checker might report the undeclared name, then
report that the sum has no type, then that `total` cannot be initialized, and later that `total`
has not been declared. Only the first of these messages would be useful.

![The error type prevents further messages about one mistake.]({{ '/images/semantics/cascade.svg' | relative_url }})

*Figure 3.4: The error type prevents further messages about one mistake.*
{: .caption}

The error type is used to prevent this. An operation with an operand of the error type has the error
type and produces no message, and a variable is declared even if its initial value contains an
error. A similar approach is taken after a syntax error. Because the parser skips some of the input,
a declaration may have been skipped, and so the checker does not report undeclared variables in the
rest of that function, or undeclared functions after a function header has been skipped. 

The main errors and warnings are listed below, and the last two rows are warnings:

| Condition | Message |
|:--|:--|
| a name declared twice in one scope | `redeclaration of 'x'` |
| a name with no declaration | `use of undeclared identifier 'x'` |
| a call before the definition | `call to undeclared function 'f'` |
| a wrong number of arguments | `'f' expects 2 arguments, got 1` |
| shapes or kinds that cannot convert | `cannot convert 'U' to 'T' in argument 1 of 'f'` |
| operand kinds an operator does not take | `invalid operands to '*' ('T' and 'U')` |
| sizes that do not fit | `dimension mismatch in '*' ('T' and 'U')` |
| a condition that is not a `bool` | `condition must be 'bool', got 'T'` |
| a label used twice | `duplicate case label '1'`, with a note at the first |
| a stray `break` | `'break' is not inside a loop or caseof` |
| a stray `continue` | `'continue' is not inside a loop` |
| a statement that cannot be executed | `unreachable code` |
| a function that can reach its end without a `return` | `control reaches the end of function 'f' without returning a value; it returns the zero value of 'T'` |

A program with errors is rejected, while warnings alone do not cause it to be rejected. Constructs
which are accepted are translated into the intermediate representation described in
[Part 4]({{ '/intermediate-representation/' | relative_url }}).

[^aho]: A. V. Aho, M. S. Lam, R. Sethi and J. D. Ullman, *Compilers: Principles, Techniques, and Tools*, 2nd edition, Addison-Wesley, 2006.
[^knuth]: D. E. Knuth, *Semantics of Context-Free Languages*, Mathematical Systems Theory 2, 1968.
