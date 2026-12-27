# Copyright headers guide

Every source file in this repository should carry this one-line header:

    © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.

Put it in the comment syntax of the file's language, at the top of the file.
If the file starts with a shebang (`#!`), the shebang stays on line 1 and the
header goes on line 2 (after an encoding declaration, if one is required on
line 1 or 2).

| Language | Header form |
|---|---|
| Python, shell, Ruby, YAML | `# © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.` |
| JavaScript, TypeScript, Go, Java, C/C++ | `// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.` |
| CSS | `/* © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE. */` |
| HTML, Markdown (optional) | `<!-- © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE. -->` |

Notes:
- Headers must never change behaviour. Do not add them to files where
  comments are not allowed (for example JSON) or to generated/binary files.
- After editing files, regenerate the authorship record:
  `python3 scripts/authorship_record.py`.
- This guide is not legal advice.
