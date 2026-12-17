---
layout: post
part: 0
date: 2026-09-20
title: "OctaC"
subtitle: "A Language for Numerical and Matrix Computation"
excerpt: "OctaC is a statically typed, C-structured language for numerical and matrix computation. In these pages we describe the language, explain the decisions behind its design, and describe how its compiler reads, checks and translates a program."
---

* TOC
{:toc}

OctaC is a statically typed, C-structured language for numerical and matrix computation. It is
designed so that programs which work with vectors and matrices can be written directly, while the
compiler checks before the program runs that the shapes of those vectors and matrices are
consistent. In these pages we describe the language, explain the decisions behind it, and describe
how its compiler reads, checks and translates a program.

The work was carried out by Syed Taha and Muhammad Usman for a Compiler Construction course, under
the supervision of Miss Sadaf Alvi, whose feedback helped to shape the goals of the project and
its technical approach.

## Motivation

The languages used for numerical work differ in when they check the shapes of matrices. Octave and
MATLAB allow vectors and matrices to be written and combined directly[^octave]<sup>,</sup>[^matlab], but they
are dynamically typed, so that a product of two matrices with incompatible shapes is reported only
when the product is evaluated. C and C++ check types before a program runs[^kr]<sup>,</sup>[^cpp], but a matrix
in these languages is a nested array or a type provided by a library. The type check therefore does
not usually extend to the shape, and the arithmetic is written as loops. OctaC combines the notation of the first group with the early
checking of the second.

![The same mistake reported at run time and at compile time.]({{ '/images/introduction/when.svg' | relative_url }})

*Figure 0.1: The same mistake reported at run time and at compile time.*
{: .caption}

This requires the compiler to know the sizes of every vector and matrix, and this leads to the
most significant decision in the design of the language: all sizes are known at compile time. A
variable either states its sizes or takes them from its initial value, and a parameter or a return
type states them. This gives the following design rule:

> The sizes of a vector or a matrix are part of its type, and a program in which the shapes of the
> operands of an operator do not fit is rejected by the compiler.
{: .note}

There are costs to this decision. A function which is written for vectors of three elements does
not accept vectors of four, and the size of an array cannot depend on a value that is only known
while the program runs. We accept these restrictions because they allow the checker to be small
and allow every shape error to be reported early.

## Matrix shapes

To see why shapes can be checked without running a program, it is useful to consider the
definition of the matrix product. Each element of the result is computed from one row of the left
operand and one column of the right operand, whose elements are multiplied in pairs and then added.
This is only defined if the row and the column have the same number of elements.

![A row of the left operand and a column of the right operand produce one element of the result.]({{ '/images/introduction/shapes.svg' | relative_url }})

*Figure 0.2: A row of the left operand and a column of the right operand produce one element of the result.*
{: .caption}

The condition depends only on the sizes of the operands, and not on the values of their elements.
This means that it can be decided from the text of the program, provided that the sizes appear in
the types. For example, the following program is rejected, because a matrix with two rows and three
columns cannot be multiplied by another matrix of the same shape:

```octac
function main() -> i32 {
    matrix<i32, 2, 3> a = [[1, 2, 3], [4, 5, 6]];
    matrix<i32, 2, 2> c = a * a;    // error: (2x3) * (2x3) has no product
    return 0;
}
```
```
main.oc:3:29: error: dimension mismatch in '*' ('matrix<i32, 2, 3>' and 'matrix<i32, 2, 3>')
```

## Design influences

OctaC is not a subset of any one language. Its matrix and vector arithmetic follows Octave and
MATLAB, and its block structure and statement syntax follow C and C++. The explicit widths in the
names of the scalar types, such as `i32` and `f64`, are taken from Rust and Zig[^rust]<sup>,</sup>[^zig].
Iteration with `for ... in` and logical operators written as words are taken from Python[^python].

One of these decisions concerns multiplication. There are two kinds of multiplication on arrays,
the matrix product and the product of corresponding elements, and a reader may confuse them if
both are written with the same symbol. For this reason `*` denotes the matrix product and `.*`
denotes the element by element product.

## Language overview

A program in OctaC is a set of functions, and execution begins in the function `main`, which has no
parameters and returns an `i32`. Statements end with a semicolon, blocks are written in braces and
comments begin with `//`. In the examples below, the comments give the values which the language
defines for the expressions.

### Range loops

```octac
function main() -> i32 {
    i32 sum = 0;
    for (i32 i = 1...5) {
        sum += i * i;
    }
    return sum;    // 55
}
```

A declaration consists of a type, a name and an initial value. The initial value is required, so
that every variable has a defined value. The range `1...5` includes both of its bounds, and the
loop variable is visible only inside the loop.

### Matrices

```octac
function main() -> i32 {
    matrix<i32> A = [[1, 2], [3, 4]];
    matrix<i32> B = [[5, 6], [7, 8]];
    matrix<i32> C = A * B;     // [[19, 22], [43, 50]]
    matrix<i32> D = A .* B;    // [[5, 12], [21, 32]]
    return 0;
}
```

A matrix literal is written as a list of rows. The sizes are omitted from these declarations, and
the compiler takes them from the literals, so that `A` is a 2 by 2 matrix from this point on. The
two products in the example give different results in every element, which illustrates why they
are written with different operators.

### Matrix-vector products

```octac
function main() -> i32 {
    matrix<f32> A = [
        [1.0, 2.0, 3.0],
        [4.0, 5.0, 6.0]
    ];
    vector<f32> x = [2.0, 1.0, 0.0];

    vector<f32> y = A * x;    // [4.0, 13.0]
    return 0;
}
```

A matrix with three columns can be multiplied by a vector of three elements, and the result is a
vector with one element for each row of the matrix. The vector is written on the right of the
operator, and the language has no product in which a vector is on the left.

### Conditional loops

```octac
function main() -> i32 {
    f32 val = 100.0;
    i32 steps = 0;
    until (val < 1.0 or steps is 20) {
        val /= 2;
        steps += 1;
    }
    return steps;    // 7
}
```

An `until` loop differs from the `while` loop of C in that its condition states when the loop should
stop. In this example the loop stops when `val` falls below 1, which happens after seven
iterations, and the second part of the condition limits the number of iterations to 20. Equality is
written with the word `is`.

```octac
function main() -> i32 {
    i32 value = 4096;
    i32 digits = 0;
    do {
        value /= 10;
        digits += 1;
    } until (value is 0);
    return digits;    // 4
}
```

In a `do ... until` loop, the condition is tested after the body. This is appropriate for counting
digits, because the number 0 also has one digit.

### Precision

```octac
function main() -> i32 {
    matrix<f16, 2, 2> A = [[1.0, 2.0], [3.0, 4.0]];
    matrix<f16> B = A * 2;
    matrix<f16, 2, 2> C = A * B;
    return 0;
}
```

The type `f16` uses half the memory of `f32`, at the cost of precision. The scalar in this example
is written as `2` and not as `2.0`, because a floating-point literal has type `f64`. The result of
the multiplication would then have type `f64`, and storing it in a matrix of `f16` would produce a
warning.

## Compiler stages

A compiler is organised as a sequence of stages[^aho]. In the compiler for OctaC, the lexer groups
the characters of a program into tokens, and the parser checks these tokens against a grammar. As
the parser recognises each construct it calls the semantic checker, and when the checker accepts a
construct it is translated into an intermediate representation.

![The path of one statement through the stages of the compiler.]({{ '/images/introduction/pipeline.svg' | relative_url }})

*Figure 0.3: The path of one statement through the stages of the compiler.*
{: .caption}

The parser, the checker and the translation work together on one construct at a time, and no syntax
tree is built between them. The remaining pages follow the order of these stages.
[Part 1]({{ '/lexical-analysis/' | relative_url }}) describes lexical analysis,
[Part 2]({{ '/syntax-analysis/' | relative_url }}) describes the grammar and the parser,
[Part 3]({{ '/semantic-analysis/' | relative_url }}) describes semantic analysis, and
[Part 4]({{ '/intermediate-representation/' | relative_url }}) describes the intermediate
representation.

[^octave]: *GNU Octave Documentation*. <https://docs.octave.org/latest/>
[^matlab]: *MATLAB Documentation*. <https://www.mathworks.com/help/matlab/>
[^kr]: B. W. Kernighan and D. M. Ritchie, *The C Programming Language*, 2nd edition, Prentice Hall, 1988.
[^cpp]: B. Stroustrup, *The C++ Programming Language*, 4th edition, Addison-Wesley, 2013.
[^rust]: S. Klabnik and C. Nichols, *The Rust Programming Language*. <https://doc.rust-lang.org/book/>
[^zig]: *Zig Language Reference*. <https://ziglang.org/documentation/>
[^python]: *The Python Language Reference*. <https://docs.python.org/3/reference/>
[^aho]: A. V. Aho, M. S. Lam, R. Sethi and J. D. Ullman, *Compilers: Principles, Techniques, and Tools*, 2nd edition, Addison-Wesley, 2006.
