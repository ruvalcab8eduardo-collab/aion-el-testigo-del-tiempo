# Despliegue de Aion

El repositorio está listo para Netlify.

Para desplegar manualmente:

```bash
npx -y @netlify/mcp@latest --site-id bb78cf7e-5b5e-4701-8ad7-ae3dbd7adb8c
```

Sitios existentes en la cuenta:
- https://guileless-liger-c306c8.netlify.app
- https://chimerical-pothos-261b5d.netlify.app
- https://cosmic-sorbet-d0f9d4.netlify.app

La app principal está en app/index.html

## GitHub Pages (publicado)

- Sitio: https://ruvalcab8eduardo-collab.github.io/aion-el-testigo-del-tiempo/
- Panel: https://ruvalcab8eduardo-collab.github.io/aion-el-testigo-del-tiempo/panel-edward.html
- Fuente: rama `gh-pages`, carpeta raíz, con los archivos de `app/`
  copiados a la raíz. Para republicar tras cambios en `app/`, vuelve a
  copiar esos archivos a la rama `gh-pages`.