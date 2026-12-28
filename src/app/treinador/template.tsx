/** Recriado a cada troca de tela: a página nova aparece com um fade curto. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
