---
"cliuno": patch
---

Stop when a template cannot be cloned. Previously the scaffolder carried on and deleted `.git` and `.github` from the current directory. Spring Boot hit this every time, because its folder name contained a space; it now scaffolds into `Spring-Boot_project`.
