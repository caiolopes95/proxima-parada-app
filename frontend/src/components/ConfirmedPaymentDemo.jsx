import { useEffect, useState } from 'react';
import { Icon } from './Icon.jsx';
import { formatMoney } from '../cart/presentation.js';
import { boletoDates, boletoDemoLine, pixDemoCode, demoCountdown } from '../checkout/paymentExperience.js';
import { downloadBoleto } from '../checkout/boletoPdf.js';

function PixTimer() {
  const [deadline] = useState(() => Date.now() + 30 * 60 * 1000);
  const [remaining, setRemaining] = useState(() => demoCountdown(deadline));
  useEffect(() => {
    const update = () => setRemaining(demoCountdown(deadline));
    const timer = setInterval(update, 1000); document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [deadline]);
  return <div className="demo-payment-timer"><span>Tempo demonstrativo restante</span>
    <strong role="timer" aria-live="off">{remaining.label}</strong>
    <p>{remaining.seconds ? 'Contagem apenas visual; reinicia ao reabrir esta confirmação.' : 'Contagem encerrada. O pedido permanece concluído e você ainda pode simular a aprovação.'}</p>
  </div>;
}

function CopyDemoCode({ value, boleto }) {
  const [feedback, setFeedback] = useState('');
  return <div className="demo-payment-copy"><label>{boleto ? 'Linha digitável fictícia — inválida' : 'Código PIX fictício — inválido'}
    <textarea rows="2" readOnly value={value} spellCheck="false" /></label>
    <button type="button" className="button button-outline" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setFeedback(boleto ? 'Linha fictícia copiada!' : 'Código fictício copiado!'); }
      catch { setFeedback('Não foi possível copiar automaticamente. Selecione o texto acima e copie manualmente.'); }
    }}>{boleto ? 'Copiar linha digitável' : 'Copiar código PIX'}</button>
    <p className="demo-copy-feedback" role="status">{feedback}</p>
  </div>;
}

export function ConfirmedPaymentDemo({ order }) {
  const pix = order.payment_method === 'PIX', [approved, setApproved] = useState(false), [pdfError, setPdfError] = useState('');
  const dates = pix ? null : boletoDates(order.created_at);
  return <section className="confirmed-payment-demo" aria-labelledby="demo-payment-heading">
    <div className="demo-payment-heading"><Icon name={pix ? 'pix' : 'barcode'} /><div>
      <span className="demo-payment-label">Demonstração visual · pedido já concluído</span>
      <h2 id="demo-payment-heading">Pagamento via {pix ? 'PIX' : 'boleto'}</h2><p>Pedido #{order.id}</p>
    </div><div className="demo-payment-total"><span>Valor total {pix ? 'do pedido' : 'do boleto'}</span><strong>{formatMoney(order.total)}</strong></div></div>
    <p className="demo-payment-disclaimer">Nenhuma cobrança será realizada. Os códigos abaixo são fictícios e não podem ser utilizados para pagamentos reais.</p>
    {approved ? <div className="demo-payment-success" role="status"><Icon name="shield" /><div>
      <h3>{pix ? 'Pagamento aprovado com sucesso!' : 'Boleto compensado com sucesso!'}</h3>
      <p>Resultado exclusivamente demonstrativo, sem alteração no pedido, no estoque ou em dados de pagamento. O status oficial continua {order.status}.</p>
    </div></div> : <>
      <div className="demo-payment-body"><div className={`demo-payment-symbol${pix ? ' is-pix' : ''}`}>
        <Icon name={pix ? 'qr' : 'barcode'} /><span>DEMO</span><p>{pix ? 'QR Code' : 'Código de barras'} ilustrativo e não escaneável</p>
      </div><div className="demo-payment-content">
        {pix ? <PixTimer /> : <dl className="demo-boleto-dates"><dt>Data de emissão</dt><dd>{dates.issued}</dd><dt>Vencimento demonstrativo</dt><dd>{dates.due}</dd>
          <dt className="demo-date-note">Três dias úteis: segunda a sexta, sem considerar feriados.</dt></dl>}
        <CopyDemoCode value={pix ? pixDemoCode(order.id) : boletoDemoLine(order.id)} boleto={!pix} />
      </div></div>
      <div className="demo-payment-actions">
        {!pix && <button className="button button-outline" type="button" onClick={() => { try { downloadBoleto(order); setPdfError(''); } catch { setPdfError('Não foi possível gerar o PDF demonstrativo. Tente novamente.'); } }}>Baixar boleto em PDF</button>}
        <button className="button" type="button" onClick={() => setApproved(true)}>{pix ? 'Simular pagamento aprovado' : 'Simular compensação bancária'}</button>
      </div>{pdfError && <p className="field-error" role="alert">{pdfError}</p>}
    </>}
    <nav className="demo-payment-links" aria-label="Navegação do pedido confirmado"><a className="text-link" href={`#/pedido/${order.id}`}>Ver detalhes do pedido</a>
      <a className="text-link" href="#/pedidos">Meus pedidos</a><a className="text-link" href="#/catalogo">Continuar comprando →</a></nav>
    <p className="demo-payment-state-note">Esta demonstração não representa um novo status de pagamento persistido. Recarregar a página reinicia apenas a experiência visual.</p>
  </section>;
}
