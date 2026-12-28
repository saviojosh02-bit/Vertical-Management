// The preview keeps the page address in memory, so the file works from any folder or inside a chat
import { ReactNode } from 'react';
import { Link, MemoryRouter } from 'react-router';
export * from 'react-router';
export const BrowserRouter = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={['/artico/overview']}><div className="pvbar"><b>Preview</b><span>Made-up students. Changes disappear when you reload.</span><Link to="/">Choose a vertical</Link><Link to="/slot-form">Tutor slot form</Link><Link to="/tutor-form">Tutor details form</Link><Link to="/admin">Setup</Link></div>{children}</MemoryRouter>;
