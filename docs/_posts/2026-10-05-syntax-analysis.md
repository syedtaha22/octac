---
layout: post
part: 2
category: Compiler
title: "Syntax Analysis"
excerpt: "In this part we describe the grammar of OctaC, the recursive descent parser which is built from it and the way in which the parser recovers from errors."
---

* TOC
{:toc}

The lexer described in [Part 1]({{ '/lexical-analysis/' | relative_url }}) produces a sequence of
tokens. Most sequences of tokens do not form programs: each of the tokens in `) return + {` is
valid, but the sequence as a whole is not. It is the task of the parser to determine whether a
sequence of tokens is a program according to a **grammar**, and to determine the structure of the
program if it is. In this part we describe the grammar of OctaC and the parser which is built from
it.

## Recursive descent

The parser uses the method of **recursive descent**, in which there is one function for each
nonterminal of the grammar, and the functions call one another as the productions require. The difficulty with this method is that a function has to choose a
production before it has seen the input which the production describes. A grammar in which this choice can be made by examining only
the next token, without any backtracking, is called an **LL(1)** grammar[^aho].

A grammar written in the most direct way does not have this property, and there are two reasons in
particular. The first is **left recursion**. A production $G \to G \mathbin{\texttt{+}} T$ would require the
function for $G$ to call itself before reading any input, so that it would never terminate. The
same language can be described by one $T$ followed by any number of repetitions of $\texttt{+} \; T$:

$$
\begin{array}{lcl}
G & \to & T \; G' \\
G' & \to & \texttt{+} \; T \; G' \; \mid \; \varepsilon
\end{array}
$$

The second reason is that two productions of one nonterminal may begin with the same symbol.
Consider the following three statements:

```octac
x = 5;       // an assignment
x[0] = 5;    // an assignment to an element of an array
x(5);        // a function call
```

Each of them begins with the name `x`, which the grammar sees as the token `ID`. A grammar with one
production for each, taking a single index in the second, is as follows:

$$
\begin{array}{lcl}
\mathit{Stmt} & \to & \texttt{ID} \; \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{ID} \; \texttt{[} \; \mathit{Expr} \; \texttt{]} \; \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{ID} \; \texttt{(} \; \mathit{Args} \; \texttt{)} \; \texttt{;}
\end{array}
$$

A parser which sees only `ID` cannot choose between these productions. The solution, known as **left
factoring**, is to read the name first and to make the choice on the token which follows it, which
is `=`, `[` or `(`:

$$
\begin{array}{lcl}
\mathit{Stmt} & \to & \texttt{ID} \; \mathit{Stmt}^{\prime} \\
\mathit{Stmt}^{\prime} & \to & \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{[} \; \mathit{Expr} \; \texttt{]} \; \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{(} \; \mathit{Args} \; \texttt{)} \; \texttt{;}
\end{array}
$$

![The choice between three statements is made after the name has been read.]({{ '/images/parser/lookahead.svg' | relative_url }})

*Figure 2.1: The choice between three statements is made after the name has been read.*
{: .caption}

## Grammar

The grammar below is obtained by applying these two transformations. Nonterminals are written as
capitalised words, the names of tokens are written in capitals and fixed symbols are written as
themselves. `ID` denotes an identifier, `=` denotes any assignment operator, $\varepsilon$ denotes the empty
string and `Program` is the start symbol.

### Programs

A program consists of one or more functions. There are no global variables.

$$
\begin{array}{lcl}
\mathit{Program} & \to & \texttt{FUNCTION} \; \texttt{ID} \; \texttt{(} \; \mathit{Params} \; \texttt{)} \; \texttt{->} \; \mathit{Type} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mathit{Program}' \\
\mathit{Program}' & \to & \texttt{FUNCTION} \; \texttt{ID} \; \texttt{(} \; \mathit{Params} \; \texttt{)} \; \texttt{->} \; \mathit{Type} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mathit{Program}' \; \mid \; \varepsilon \\
\mathit{Params} & \to & \mathit{ParamList} \; \mid \; \varepsilon \\
\mathit{ParamList} & \to & \mathit{Type} \; \texttt{ID} \; \mathit{ParamList}' \\
\mathit{ParamList}' & \to & \texttt{,} \; \mathit{Type} \; \texttt{ID} \; \mathit{ParamList}' \; \mid \; \varepsilon
\end{array}
$$

The sizes of a vector or a matrix may be omitted from a type. The places in which this is permitted
are determined by semantic rules, which are described in
[Part 3]({{ '/semantic-analysis/' | relative_url }}).

$$
\begin{array}{lcl}
\mathit{Type} & \to & \texttt{SCALAR} \; \mid \; \texttt{STRING} \\
 & \mid & \texttt{VECTOR} \; \texttt{<} \; \texttt{SCALAR} \; \mathit{Type}' \; \mid \; \texttt{MATRIX} \; \texttt{<} \; \texttt{SCALAR} \; \mathit{Type}'' \\
\mathit{Type}' & \to & \texttt{>} \; \mid \; \texttt{,} \; \texttt{INT} \; \texttt{>} \\
\mathit{Type}'' & \to & \texttt{>} \; \mid \; \texttt{,} \; \texttt{INT} \; \texttt{,} \; \texttt{INT} \; \texttt{>}
\end{array}
$$

### Statements

The nonterminal $\mathit{Stmt}^{\prime}$ carries out the choice shown in Figure 2.1. In the same way, $\mathit{Stmt}^{\prime\prime\prime}$
distinguishes the two forms of the `for` statement, which are identical up to the name of the loop
variable. A `case` label is a literal, which may have a sign, so that the value of every label is
known to the compiler.

$$
\begin{array}{lcl}
\mathit{Stmts} & \to & \mathit{Stmts}' \\
\mathit{Stmts}' & \to & \mathit{Stmt} \; \mathit{Stmts}' \; \mid \; \varepsilon \\
\mathit{Stmt} & \to & \mathit{Type} \; \texttt{ID} \; \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{ID} \; \mathit{Stmt}' \\
 & \mid & \texttt{IF} \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mathit{ElseIfs} \; \mathit{Stmt}'' \\
 & \mid & \texttt{FOR} \; \texttt{(} \; \mathit{Type} \; \texttt{ID} \; \mathit{Stmt}''' \\
 & \mid & \texttt{UNTIL} \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \\
 & \mid & \texttt{DO} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \texttt{UNTIL} \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \texttt{;} \\
 & \mid & \texttt{CASEOF} \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Cases} \; \mathit{Stmt}'''' \\
 & \mid & \texttt{RETURN} \; \mathit{Expr} \; \texttt{;} \\
 & \mid & \texttt{BREAK} \; \texttt{;} \\
 & \mid & \texttt{CONTINUE} \; \texttt{;} \\
\mathit{Stmt}' & \to & \texttt{=} \; \mathit{Expr} \; \texttt{;} \; \mid \; \texttt{[} \; \mathit{Expr} \; \texttt{]} \; \mathit{Stmt}''''' \; \mid \; \texttt{(} \; \mathit{Args} \; \texttt{)} \; \texttt{;} \\
\mathit{Stmt}'' & \to & \texttt{ELSE} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mid \; \varepsilon \\
\mathit{Stmt}''' & \to & \texttt{=} \; \mathit{Expr} \; \texttt{...} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mid \; \texttt{IN} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \\
\mathit{Stmt}'''' & \to & \texttt{\}} \; \mid \; \texttt{DEFAULT} \; \texttt{:} \; \mathit{Stmts} \; \texttt{\}} \\
\mathit{Stmt}''''' & \to & \texttt{=} \; \mathit{Expr} \; \texttt{;} \; \mid \; \texttt{[} \; \mathit{Expr} \; \texttt{]} \; \texttt{=} \; \mathit{Expr} \; \texttt{;} \\
\mathit{ElseIfs} & \to & \mathit{ElseIfs}' \\
\mathit{ElseIfs}' & \to & \texttt{ELSEIF} \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \texttt{\{} \; \mathit{Stmts} \; \texttt{\}} \; \mathit{ElseIfs}' \; \mid \; \varepsilon \\
\mathit{Cases} & \to & \mathit{Cases}' \\
\mathit{Cases}' & \to & \texttt{CASE} \; \mathit{CaseVal} \; \texttt{:} \; \mathit{Stmts} \; \mathit{Cases}' \; \mid \; \varepsilon \\
\mathit{CaseVal} & \to & \texttt{INT} \; \mid \; \texttt{FLOAT} \; \mid \; \texttt{STRING\_LIT} \\
 & \mid & \texttt{BOOL\_LIT} \; \mid \; \texttt{PLUSMINUS} \; \mathit{CaseVal}' \\
\mathit{CaseVal}' & \to & \texttt{INT} \; \mid \; \texttt{FLOAT}
\end{array}
$$

### Expressions

The precedence of operators could be given separately from the grammar, but it is expressed here in
the grammar itself: there is one nonterminal for each level of precedence, and each is defined in terms
of the level below it. A sum, for example, consists of one or more products, and therefore the
multiplication in `1 + 2 * 3` is grouped before the addition.

![The levels of precedence, each of which is defined in terms of the level below.]({{ '/images/parser/ladder.svg' | relative_url }})

*Figure 2.2: The levels of precedence, each of which is defined in terms of the level below.*
{: .caption}

The operator `is not` consists of two tokens, and it is handled by $\mathit{Comp}^{\prime\prime}$. After `is`, the next
token is either `not` or the first token of an operand, so that one token of lookahead is again
sufficient.

$$
\begin{array}{lcl}
\mathit{Expr} & \to & \mathit{AndExpr} \; \mathit{Expr}' \\
\mathit{Expr}' & \to & \texttt{OR} \; \mathit{AndExpr} \; \mathit{Expr}' \; \mid \; \varepsilon \\
\mathit{AndExpr} & \to & \mathit{NotExpr} \; \mathit{AndExpr}' \\
\mathit{AndExpr}' & \to & \texttt{AND} \; \mathit{NotExpr} \; \mathit{AndExpr}' \; \mid \; \varepsilon \\
\mathit{NotExpr} & \to & \texttt{NOT} \; \mathit{NotExpr} \; \mid \; \mathit{Comp} \\
\mathit{Comp} & \to & \mathit{Sum} \; \mathit{Comp}' \\
\mathit{Comp}' & \to & \texttt{<} \; \mathit{Sum} \; \mid \; \texttt{>} \; \mathit{Sum} \; \mid \; \texttt{<=} \; \mathit{Sum} \; \mid \; \texttt{>=} \; \mathit{Sum} \; \mid \; \texttt{IS} \; \mathit{Comp}'' \; \mid \; \varepsilon \\
\mathit{Comp}'' & \to & \mathit{Sum} \; \mid \; \texttt{NOT} \; \mathit{Sum} \\
\mathit{Sum} & \to & \mathit{Product} \; \mathit{Sum}' \\
\mathit{Sum}' & \to & \texttt{PLUSMINUS} \; \mathit{Product} \; \mathit{Sum}' \; \mid \; \varepsilon \\
\mathit{Product} & \to & \mathit{Operand} \; \mathit{Product}' \\
\mathit{Product}' & \to & \texttt{STAR\_SLASH\_MOD} \; \mathit{Operand} \; \mathit{Product}' \\
 & \mid & \texttt{.*} \; \mathit{Operand} \; \mathit{Product}' \\
 & \mid & \texttt{./} \; \mathit{Operand} \; \mathit{Product}' \\
 & \mid & \varepsilon \\
\mathit{Operand} & \to & \texttt{PLUSMINUS} \; \mathit{Operand} \; \mid \; \mathit{IndexedData} \\
\mathit{IndexedData} & \to & \mathit{Data} \; \mathit{IndexedData}' \\
\mathit{IndexedData}' & \to & \texttt{'} \; \mathit{IndexedData}' \; \mid \; \texttt{[} \; \mathit{Expr} \; \texttt{]} \; \mathit{IndexedData}' \; \mid \; \varepsilon \\
\mathit{Data} & \to & \texttt{ID} \; \mathit{Data}' \; \mid \; \texttt{INT} \; \mid \; \texttt{FLOAT} \; \mid \; \texttt{STRING\_LIT} \\
 & \mid & \texttt{BOOL\_LIT} \; \mid \; \texttt{(} \; \mathit{Expr} \; \texttt{)} \; \mid \; \texttt{[} \; \mathit{Args} \; \texttt{]} \\
\mathit{Data}' & \to & \texttt{(} \; \mathit{Args} \; \texttt{)} \; \mid \; \varepsilon \\
\mathit{Args} & \to & \mathit{ArgList} \; \mid \; \varepsilon \\
\mathit{ArgList} & \to & \mathit{Expr} \; \mathit{ArgList}' \\
\mathit{ArgList}' & \to & \texttt{,} \; \mathit{Expr} \; \mathit{ArgList}' \; \mid \; \varepsilon
\end{array}
$$

## Parsing functions

Given a grammar with this property, each function of the parser follows the productions of its
nonterminal directly. It examines the next token, selects the corresponding production and then
matches the tokens and calls the functions for the nonterminals on the right side, in order. For
example, the function for `Data` is as follows:

```
data():
    switch next token:
        ID:                                 consume; dataP()
        INT, FLOAT, STRING_LIT, BOOL_LIT:   consume
        (:                                  consume; expr(); match(")")
        [:                                  consume; args(); match("]")
        otherwise:                          report "expected an expression"; recover
```

The operation `match` consumes the next token if it is the one which is required, and reports an
error otherwise.

### Parse trees

The calls which are made while a program is parsed can be drawn as a tree, which is called a
**parse tree**. The parser does not store this tree, but it is useful for showing what the functions
do. In the figures, a prime is written as `P`, followed by a number from two upwards. Nonterminals are outlined in black (white in the dark theme), tokens are outlined in red, and
nonterminals which derived the empty string are outlined in grey with a dashed line. We first consider a minimal program:

```octac
function main() -> i32 {
    return 0;
}
```
![The parse tree of the minimal program.]({{ '/images/parser/tree-minimal.svg' | relative_url }})

*Figure 2.3: The parse tree of a minimal program.*
{: .caption}

The long chain of nodes above the literal `0` corresponds to the levels shown in Figure 2.2. A
literal on its own passes through every level of precedence, and at each level the part of the
production to the right derives the empty string. The purpose of the levels becomes clear when there are operators, as in the following example:

```octac
function foo() -> i32 {
    i32 x = 1 + 2 * 3;
}
```

![The parse tree of a declaration with an addition and a multiplication.]({{ '/images/parser/tree-precedence.svg' | relative_url }})

*Figure 2.4: The parse tree of a declaration which contains an addition and a multiplication.*
{: .caption}

The operator `+` is a child of `SumP`, next to a single `Product` which contains the whole of
`2 * 3`. The grouping of the expression can therefore be read from the shape of the tree.

## Semantic actions

A parser which only reported whether a program is well formed would require the later stages to
read the program again. To avoid this, the parser calls a function of the semantic checker at
certain points in a production. In the terminology of **translation schemes**, these points are
called **action symbols**[^aho]. They do not match any input, and the parser reaches them in the
order in which they appear in the production.

![The calls made while the parser reads the statement total += x.]({{ '/images/parser/actions.svg' | relative_url }})

*Figure 2.5: The calls made while the parser reads the statement total += x.*
{: .caption}

This means that a statement has been checked and translated by the time its semicolon has been
read. Information is passed between the stages through the calls themselves: a value which a
nonterminal inherits is a parameter of its function, and a value which it synthesizes is returned
to the caller. For this reason no syntax tree is needed.

## Error recovery

As with lexical errors, it is preferable for the parser to report as many errors as it can each
time it is run. The difficulty is in deciding where to resume. After an error the parser no longer
knows what construct it is reading, and a poor choice of where to continue may produce further
messages about code which is correct.

The parser therefore resumes only at points where the structure of the program is known. Within a block, it skips to the end of the incorrect statement, which is the next `;` at the same depth of
braces, or the end of a block which the statement opened. Outside a block, it skips to the next
`function`. This strategy is known as **panic mode** recovery[^aho].

![Recovery from an error in a statement.]({{ '/images/parser/recovery.svg' | relative_url }})

*Figure 2.6: Recovery from an error in a statement.*
{: .caption}

A diagnostic states what the grammar permitted at the point of the error and what was found
instead:

```
main.oc:2:13: error: expected an expression but found ';'
 2 |     i32 x = ;
   |             ^
```

The following table gives further examples:

| Input | Diagnostic |
|:--|:--|
| `i32 x = ;` | `expected an expression but found ';'` |
| `function -> i32 {` | `expected an identifier but found '->'` |
| `for (i32 i 0...1) {` | `expected an assignment operator or 'in' but found '0'` |
| `matrix<f32, 2> m = 1;` | `expected ',' but found '>'` |

Two errors at the same token are reported only once, and a file which ends while several blocks are
open produces a single message. If there is any error, the program is not translated. A program
which is accepted by the parser is well formed, and
[Part 3]({{ '/semantic-analysis/' | relative_url }}) describes the checks which determine whether it
is also meaningful.

[^aho]: A. V. Aho, M. S. Lam, R. Sethi and J. D. Ullman, *Compilers: Principles, Techniques, and Tools*, 2nd edition, Addison-Wesley, 2006.
