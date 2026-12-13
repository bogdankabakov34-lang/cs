import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode; lang: 'ru' | 'en'; }
interface State { error: Error | null; }

/** Страховка от «белого экрана»: пользователь видит понятное сообщение, а не stack trace. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[mcp3d] renderer error', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const ru = this.props.lang === 'ru';
    return (
      <div className="mcp-app" style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="mcp-modal" style={{ width: 'min(460px, 92vw)' }}>
          <div className="mcp-modal-head"><h2>{ru ? 'Что-то пошло не так' : 'Something went wrong'}</h2></div>
          <div className="mcp-modal-body">
            <p className="mb-2">{ru ? 'Редактор столкнулся с неожиданной ошибкой. Черновик сохранён, можно перезагрузить окно.' : 'The editor hit an unexpected error. Your draft is saved, you can reload the window.'}</p>
            <pre className="mcp-code">{this.state.error.message}</pre>
          </div>
          <div className="mcp-modal-foot">
            <button className="mcp-btn mcp-btn-primary" onClick={() => window.location.reload()}>{ru ? 'Перезагрузить' : 'Reload'}</button>
          </div>
        </div>
      </div>
    );
  }
}
