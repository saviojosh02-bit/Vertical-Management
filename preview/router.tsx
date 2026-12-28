// The preview keeps the page address in memory, so the file works from any folder or inside a chat.
// Links carry no web address: chat previews stop every real link with an "Open external link" question
import { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate, useResolvedPath } from 'react-router';
export * from 'react-router';
export function Link({ to, children, className, onClick, ...rest }: any) {
  const nav = useNavigate(), go = (e: any) => { onClick?.(e); if (!e.defaultPrevented) { e.preventDefault(); nav(to); } };
  return <a {...rest} role="link" tabIndex={0} data-to={typeof to === 'string' ? to : to.pathname} className={className} style={{ cursor: 'pointer', textDecorationLine: className ? undefined : 'underline' }} onClick={go} onKeyDown={(e) => e.key === 'Enter' && go(e)}>{children}</a>;
}
export function NavLink({ to, className, ...rest }: any) { const p = useResolvedPath(to).pathname, on = useLocation().pathname, act = on === p || on.startsWith(p + '/'); return <Link to={to} className={[className, act ? 'active' : 'nav'].filter(Boolean).join(' ')} aria-current={act ? 'page' : undefined} {...rest} />; }
export const BrowserRouter = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/artico/overview']}><div className="pvbar"><b>Preview</b><span>Made-up students. Changes disappear when you reload.</span><Link to="/">Choose a vertical</Link><Link to="/slot-form">Tutor slot form</Link><Link to="/tutor-form">Tutor details form</Link><Link to="/admin">Setup</Link></div>{children}</MemoryRouter>;
