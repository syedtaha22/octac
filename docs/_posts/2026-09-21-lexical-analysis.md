---
layout: post
part: 1
category: Compiler
title: "Lexical Analysis"
excerpt: "In this part we describe the tokens of OctaC, the finite automaton which recognises them and the algorithm which drives it."
---

* TOC
{:toc}

A source program reaches the compiler as a sequence of characters. The grammar of a language,
however, is stated in terms of larger units, such as keywords, names, numbers and operators, which
are called **tokens**[^aho]. The grouping of characters into tokens is called lexical analysis, and
it is carried out by the lexer. In this part we describe the tokens of OctaC and the method by
which the lexer recognises them.

## Tokens

Consider the statement `i32 count = 10;`. It consists of a type name, the name of a variable, an
assignment operator, a number and a semicolon. The
lexer produces one token for each of these.

![The statement consists of fifteen characters and five tokens.]({{ '/images/lexer/tokens.svg' | relative_url }})

*Figure 1.1: The statement consists of fifteen characters and five tokens.*
{: .caption}

Each token has a name, which is used by the grammar in
[Part 2]({{ '/syntax-analysis/' | relative_url }}), and some tokens also have a value, which is used
by later stages. This distinction is useful because the grammar treats some lexemes in the same way
although their meanings differ. For example, `i32` and `f64` are both given the name `SCALAR`, and
the value records which of them was written. A token such as a semicolon has only one possible
lexeme, so it needs no value. Spaces separate tokens but do not produce tokens of their own.

The complete set of tokens is as follows:

| Category | Lexemes | Token |
|:--|:--|:--|
| Loop keywords | `for` `do` `until` `continue` | `FOR` `DO` `UNTIL` `CONTINUE` |
| Function keywords | `function` `return` | `FUNCTION` `RETURN` |
| Conditional keywords | `if` `else` `elseif` `caseof` `case` `default` | `IF` `ELSE` `ELSEIF` `CASEOF` `CASE` `DEFAULT` |
| Word operators | `and` `or` `not` `is` `in` | `AND` `OR` `NOT` `IS` `IN` |
| Other keywords | `break` | `BREAK` |
| Scalar types | `i64` `i32` `i16` `f64` `f32` `f16` `bool` | `SCALAR`, value |
| Other types | `vector` `matrix` `string` | `VECTOR` `MATRIX` `STRING` |
| Braces and brackets | `{` `}` `(` `)` `[` `]` | `LBRACE` `RBRACE` `LPAREN` `RPAREN` `LBRACKET` `RBRACKET` |
| Other punctuation | `;` `,` `:` `->` `...` | `SEMICOLON` `COMMA` `COLON` `ARROW` `ELLIPSIS` |
| Arithmetic | `+` `-` | `PLUSMINUS`, value |
| Arithmetic | `*` `/` `%` | `STAR_SLASH_MOD`, value |
| Matrix operators | `'` `.*` `./` | `TRANSPOSE` `DOT_STAR` `DOT_SLASH` |
| Comparison | `<` `>` `<=` `>=` | `LESS` `GREATER` `LESS_EQ` `GREATER_EQ` |
| Assignment | `=` `+=` `-=` `*=` `/=` | `ASSIGNMENT`, value |
| Identifier | `[a-zA-Z][a-zA-Z0-9_]*` | `IDENTIFIER`, value |
| Bool literal | `true` `false` | `BOOL_LIT`, value |
| Integer literal | `[0-9]+` | `INT`, value |
| Float literal | `[0-9]+\.[0-9]+` or `[0-9]+(\.[0-9]+)?[eE][+-]?[0-9]+` | `FLOAT`, value |
| String literal | `"[^"\n]*"` | `STRING_LIT`, value |
| Produced by the lexer | end of input, unrecognized text | `COMPILER_EOF` `COMPILER_ERROR` |

There are no symbols for equality and inequality. These are written with the keywords `is` and
`is not`, so that the symbol `=` is used only for assignment.

## Finite automata

The lexemes of each class of token can be described by a regular expression, and each regular
expression can be recognised by a **deterministic finite automaton** (DFA). A DFA consists of a
finite set of states $Q$, a finite input alphabet $\Sigma$, a transition function
$\delta : Q \times \Sigma \to Q$, a start state $q_0 \in Q$ and a set of accepting states
$F \subseteq Q$[^aho]<sup>,</sup>[^hopcroft]. The
automata for the different classes can be combined into one, which is driven by a transition table.

The automaton only needs to recognise the form of a
lexeme, such as a word, a number or an operator. The name of the token is decided after the lexeme
has been recognised. For example, the keyword `until` and the variable name `total` have the same
form, so the automaton reads them in the same way, and a table of keywords is then used to
distinguish them. If this were not done, every keyword would require a separate sequence of states.

### Character classes

A transition table with one column for every possible byte would be large and would contain many
identical columns, because most letters are treated in the same way. Each byte is therefore first
mapped to one of 17 character classes. The letters `e` and `E` form a separate class, because after
a sequence of digits they begin an exponent.

| Class | Characters |
|:--|:--|
| `LETTER` | letters except `e` `E` |
| `EXP` | `e` `E` |
| `DIGIT` | `0` to `9` |
| `_` | `_` |
| `WS` | space, tab, `\v`, `\f`, `\r` |
| `NL` | newline |
| `QUOTE` | `"` |
| `DOT` | `.` |
| `PLUS` | `+` |
| `MINUS` | `-` |
| `STAR` | `*` |
| `SLASH` | `/` |
| `LT` | `<` |
| `GT` | `>` |
| `EQ` | `=` |
| `SIMPLE` | `%` `'` `(` `)` `,` `:` `;` `[` `]` `{` `}` |
| `OTHER` | anything else |

### States

The automaton has 19 states. A state is said to be accepting if the characters read up to that
point form a token, and each accepting state has an action which determines how the token is named.
The states which are not accepting are intermediate steps towards longer lexemes.

| State | Reached after reading | Action |
|:--|:--|:--|
| `DEAD` | nothing can continue | none |
| `START` | nothing yet | none |
| `IDENT` | a word | keyword lookup, else identifier |
| `INT` | digits | integer literal |
| `INT_DOT` | digits and a dot | none |
| `FLOAT` | digits, a dot, digits | float literal |
| `EXP` | a number and `e` or `E` | none |
| `EXP_SIGN` | the same and a sign | none |
| `FLOAT_EXP` | a number with a complete exponent | float literal |
| `OP_DONE` | an operator or punctuator that cannot grow | operator lookup |
| `MINUS` | `-`, which may become `->` or `-=` | operator lookup |
| `OP_EQ` | `<` `>` `+` `*`, which may take `=` | operator lookup |
| `SLASH` | `/`, which may become `/=` or a comment | operator lookup |
| `COMMENT` | `//` and the rest of the line | skip |
| `DOT` | `.` | none |
| `DOT_DOT` | `..` | none |
| `STR_BODY` | an opening quote and text | none |
| `STR_END` | a complete string | string literal |
| `WS` | whitespace | skip |

## Automaton

In this section we describe the parts of the automaton which recognise each class of token, and
then the automaton which results from combining them. In each figure, accepting states are drawn
with a double circle.

### Words

A word consists of a letter followed by any number of letters, digits and underscores. The same
part of the automaton recognises identifiers, keywords, type names and the two boolean literals,
for the reason given above. A word cannot begin with an underscore, so that `_hidden` is a lexical
error.

![The states START and IDENT. A letter leads from START to IDENT, which loops on letters, digits and underscores.]({{ '/images/lexer/dfa-identifiers.svg' | relative_url }})

*Figure 1.2: The states which recognise words.*
{: .caption}

### Punctuation

Most punctuation tokens consist of a single character. The arrow `->` and the ellipsis `...` are
longer, and the states through which they pass are not accepting in this part of the automaton,
because neither `-.` nor a pair of dots is a punctuation token.

![The states for punctuation, from START to OP_DONE directly or through MINUS, or DOT and DOT_DOT.]({{ '/images/lexer/dfa-punctuation.svg' | relative_url }})

*Figure 1.3: The states which recognise punctuation.*
{: .caption}

### Operators

Some operators are prefixes of longer operators. The character `+`, for example, is an operator
and is also the first character of `+=`. The state reached after reading `+` is therefore
accepting, although the automaton can continue from it. A single dot is not an operator, so the
state reached after reading it is not accepting, and it leads only to `.*` and `./`.

![The states for operators: START leads to OP_DONE, MINUS, OP_EQ, SLASH and DOT.]({{ '/images/lexer/dfa-operators.svg' | relative_url }})

*Figure 1.4: The states which recognise operators.*
{: .caption}

### Constants

An integer is a sequence of digits. A dot followed by further digits makes it a floating-point
number, and either may be followed by an exponent. The intermediate states, which are reached
after the dot, after the letter `e` and after the sign of an exponent, are not accepting, so that
`1.` and `1e+` are not numbers. A floating-point number has digits on both sides of the dot, which
means that `.5` is also not a number. A string literal begins and ends with a double quote on the
same line, and it has no escape sequences.

![The states for integer, float and string literals.]({{ '/images/lexer/dfa-constants.svg' | relative_url }})

*Figure 1.5: The states which recognise numbers and strings.*
{: .caption}

### Skipped input

Whitespace and comments are recognised in the same way as other input, but the accepting states
which recognise them do not produce a token. A comment begins with `//` and continues to the end of
the line.

![The states for whitespace and for line comments.]({{ '/images/lexer/dfa-skipped.svg' | relative_url }})

*Figure 1.6: The states which recognise whitespace and comments.*
{: .caption}

### Lexer tokens

Two tokens are produced by the lexer itself and do not correspond to any text. The lexer tests for
the end of the input before it runs the automaton, and produces `COMPILER_EOF`, so that the parser
can detect that no tokens remain. If no accepting state can be reached from the current position,
the lexer produces `COMPILER_ERROR`.

![START leads to COMPILER_EOF at the end of input, and DEAD gives COMPILER_ERROR.]({{ '/images/lexer/dfa-compiler.svg' | relative_url }})

*Figure 1.7: The two tokens produced by the lexer itself.*
{: .caption}

### Combined automaton

The parts described above share a single start state, and parts whose lexemes begin in the same
way share the corresponding states. A state which is accepting in any one part is accepting in the
combined automaton. Transitions which are not shown lead to a dead state.

![The complete automaton of the lexer, joining the previous figures under one start state.]({{ '/images/lexer/dfa-merged.svg' | relative_url }})

*Figure 1.8: The complete automaton of the lexer.*
{: .caption}

## Maximal munch

The automaton determines which strings are tokens, but it does not determine where one token ends
and the next begins, and some inputs can be divided in more than one way. The lexer uses the rule known as
**maximal munch**, according to which it takes, at each step, the longest prefix of the
remaining input which forms a token[^aho].

The longest token cannot be known before it has been read. The lexer therefore follows transitions
for as long as they exist, and records the position each time it enters an accepting state. When no
further transition exists, it returns to the last recorded position.

![The first three characters of the input 0...2.]({{ '/images/lexer/munch.svg' | relative_url }})

*Figure 1.9: The first three characters of the input 0...2.*
{: .caption}

In this example, the lexer emits the integer 0, then reads the three dots as an ellipsis, and then
reads the integer 2. In the same way, the input `1e+;` is divided into the integer `1`, the
identifier `e`, the operator `+` and a semicolon, because neither `1e` nor `1e+` is a token.

## Scanning algorithm

These elements are combined in a single operation, `next`, which returns one token each time it is
called. The scanner keeps the current position in the source, together with the line and column,
both of which are counted from 1. To scan a whole program, `tokenize` calls `next` repeatedly and
collects the tokens until it receives `COMPILER_EOF`.

![The flow of tokenize, which calls next until it returns the end of input token.]({{ '/images/lexer/scan-loop.svg' | relative_url }})

*Figure 1.10: The scanning of a whole program.*
{: .caption}

Within one call, `next` first checks whether any input remains. If it does, the lexer follows the
automaton for as long as it can, and then goes back to the last accepting state which it passed.
Whitespace and comments are skipped, so that `next` starts again without returning. Any other
lexeme is named: a word is looked up in the table of keywords, and is an identifier if it is not
found there, operators and punctuation are looked up in a second table, and literals are named
according to the accepting state. Each token records the position at which it began, so that later
diagnostics can refer to the source.

## Lexical errors

Text which does not form a token becomes an error token. The lexer reports it and continues, so
that one run reports every lexical error in a file:

```
errors.oc:3:10: error: unrecognized lexeme '..'
 3 | i32 y = 3..4;
   |          ^~
```

The parser is run only if there are no such errors.
[Part 2]({{ '/syntax-analysis/' | relative_url }}) describes parsing.

[^aho]: A. V. Aho, M. S. Lam, R. Sethi and J. D. Ullman, *Compilers: Principles, Techniques, and Tools*, 2nd edition, Addison-Wesley, 2006.
[^hopcroft]: J. E. Hopcroft, R. Motwani and J. D. Ullman, *Introduction to Automata Theory, Languages, and Computation*, 3rd edition, Pearson, 2006.
