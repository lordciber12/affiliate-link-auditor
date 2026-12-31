# Copyright headers guide

Every source file should carry the following line at the top, in the file's comment syntax:

```
© 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.
```

If the file starts with a shebang, the shebang stays on line 1 and the header goes on line 2.

| File type | Comment syntax |
| --- | --- |
| Python, shell, Ruby, YAML | `# © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.` |
| JavaScript, TypeScript, Go, Java, C | `// © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE.` |
| CSS | `/* © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE. */` |
| HTML, Markdown (optional) | `<!-- © 2026 Anthony Atencio / ElementX Corporation. All rights reserved. See LICENSE. -->` |

## Notes

- Headers must never change behaviour.
- Do not add headers to JSON, generated or binary files.
- After editing files, regenerate the authorship record with `python3 scripts/authorship_record.py`.
- Not legal advice.
