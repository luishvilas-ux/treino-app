# Backup e teste no celular

## Backup do banco (Supabase)
1. Supabase > projeto > Database > Backups. Veja se há backup diário (planos pagos) e a data do último.
2. No plano gratuito não há backup automático. Faça um manual de vez em quando:
   - Database > Backups > baixar, ou
   - `supabase db dump --linked -f backup-AAAA-MM-DD.sql` (CLI do Supabase).
3. Guarde o arquivo fora do computador (Drive). Não coloque no GitHub: o repositório é público e o dump tem dados de alunos.

## Roteiro de teste no celular
Treinador:
- [ ] Entrar, abrir Alunos > um aluno > Questionários e enviar pelo WhatsApp.
- [ ] Fichas > Importar do Claude: copiar o pedido, abrir o Claude, colar a resposta e conferir o resumo verde (sessões, exercícios, nomes fora da biblioteca).
- [ ] Importar, revisar a ficha e tocar em "Ativar ficha agora".
- [ ] Exercícios: conferir os grupos musculares.

Aluno (conta separada ou "Meus treinos"):
- [ ] Responder o questionário pelo link.
- [ ] Ver a ficha ativa, iniciar o treino, registrar cargas e finalizar.
- [ ] Ver histórico e evolução de cargas.
- [ ] Instalar o app na tela inicial e abrir sem internet.
