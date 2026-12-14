# Versión Claude

Commit f0dadb73d3654733ec51bf81500c228f956c9d58. Rama y etiqueta version-claude verificadas en GitHub. El archivo local «versión claude.bundle» contiene ambas referencias y el historial completo. Incluye los 75 cambios originales y la transición incompleta a v5.

Cuando Franco pida «volvamos a lo que había hecho con Claude», conservar primero los cambios posteriores en otra rama, suspender temporalmente la recolección y trabajar con main actualizado y limpio. Verificar el hash antes de restaurar. Ejecutar por separado y detenerse ante cualquier error.

    git fetch origin --tags
    git rev-parse "refs/tags/version-claude^{commit}"
    git branch respaldo-antes-de-restaurar HEAD
    git restore --source=refs/tags/version-claude --staged --worktree -- .
    git diff --cached --exit-code refs/tags/version-claude
    npm.cmd ci
    npm.cmd run check
    git commit -m "Restaurar versión Claude"
    git push origin main

Confirmar que el árbol de main y el de la etiqueta son idénticos antes de reactivar el cron. Nunca hacer push forzado. Sin GitHub, validar con git bundle verify "versión claude.bundle" y clonar con git clone -b version-claude "versión claude.bundle" PokeHall-recuperado.
