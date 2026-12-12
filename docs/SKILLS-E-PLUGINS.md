# Skills, plugins e MCPs (executar na máquina do Borges)

Não executei nada disto no ambiente em nuvem. Revise cada skill antes (origem, licença) e rode dentro do repositório:

```bash
npx skills add anthropics/skills --skill frontend-design
npx skills add anthropics/skills --skill webapp-testing
npx skills add nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max
npx skills add Leonxlnx/taste-skill --skill design-taste-frontend
npx skills add pbakaus/impeccable --skill impeccable
npx skills add emilkowalski/skills --skill emil-design-eng
npx skills add vercel-labs/agent-skills --skill web-design-guidelines
claude plugin install frontend-design@claude-plugins-official
claude plugin install playwright@claude-plugins-official
claude mcp list   # conferir antes de adicionar playwright / chrome-devtools
```
Use em etapas (audit → critique → polish), não todas ao mesmo tempo. shadcn/ui exige Tailwind, que o projeto não usa: avaliar antes de adotar.
