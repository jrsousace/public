export const name = 'FINANCEIRO';

export function init() {
    console.log('Módulo FINANCEIRO inicializado e integrado ao Compliance.');
    window.renderFinanceiro = renderFinanceiro;
    window.abrirModalAprovacaoPod = abrirModalAprovacaoPod;
    window.confirmarAprovacaoEletra = confirmarAprovacaoEletra;
    window.rejeitarPodEletra = rejeitarPodEletra;
}

// ============================================================================
// TASK 6.1: FILA DE AUDITORIA FINANCEIRA (CINTURÃO DE SEGURANÇA)
// ============================================================================
window.renderFinanceiro = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Sincronizando Fila de Compliance Financeiro...</div>';
    
    try {
        const viagens = await StorageManager.getViagens();
        // Captura estritamente as rotas que concluíram as descargas e aguardam validação de canhotos
        const fila = viagens.filter(v => v.statusTracking === 'AGUARDANDO VALIDAÇÃO POD');

        let htmlRows = fila.map(v => {
            let qtdParadas = v.paradas ? v.paradas.length : 0;
            let valorFrete = v.valorFechado || v.valorAcordado || 0;
            let formatFrete = valorFrete > 0 ? `R$ ${parseFloat(valorFrete).toLocaleString('pt-BR', {minimumFractionDigits: 2})}` : 'Conforme Tabela de Frete';

            return `
            <tr style="border-bottom:1px solid #333; background: var(--bg-asfalto);" class="row-hover">
                <td style="padding:12px;">
                    <strong style="color:var(--eletra-aqua); font-size:0.95rem;">OE: ${v.oe || 'N/A'}</strong>
                    <br><span style="font-size:0.7rem; color:#888;">ID Doc: ${v.id_doc}</span>
                </td>
                <td>
                    <strong style="color:white;">${v.transportadora || 'Não Identificada'}</strong>
                    <br><span style="font-size:0.7rem; color:#aaa;">Placa: ${v.placa || 'N/A'} | Motorista: ${v.motorista || 'N/A'}</span>
                </td>
                <td><span style="color:#aaa;">${qtdParadas} Local(is) de Entrega</span></td>
                <td><strong style="color: #39FF14;">${formatFrete}</strong></td>
                <td style="text-align:right;">
                    <button class="mark-btn btn-auditar-pod" data-id="${v.id_doc}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:6px 12px; font-weight:bold;">
                        <i class="fa-solid fa-stamp"></i> AUDITAR COMPROVANTES
                    </button>
                </td>
            </tr>`;
        }).join('');

        const template = document.getElementById('tpl-financeiro-main');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-financeiro-main não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);
        
        const tbody = clone.getElementById('financeiro-tbody');
        if (tbody) tbody.innerHTML = htmlRows || '<tr><td colspan="5" style="text-align:center; padding:30px; color:#666; font-style:italic;"><i class="fa-solid fa-circle-check" style="color:#39FF14; margin-right:5px;"></i> Nenhuma viagem retida na mesa financeira. Operação 100% auditada.</td></tr>';

        const wrapper = document.createElement('div');
        wrapper.appendChild(clone);

        wrapper.addEventListener('click', function(e) {
            const btnAuditar = e.target.closest('.btn-auditar-pod');
            if (btnAuditar) {
                window.abrirModalAprovacaoPod(btnAuditar.getAttribute('data-id'));
                return;
            }

            const btnCloseModal = e.target.closest('.btn-close-modal-pod');
            if (btnCloseModal) {
                const modalAprovarPod = document.getElementById('modal-aprovar-pod');
                const modalBackdrop = document.getElementById('modal-backdrop');
                if (modalAprovarPod) modalAprovarPod.style.display = 'none';
                if (modalBackdrop) modalBackdrop.style.display = 'none';
                return;
            }

            const btnConfirmAprovacao = e.target.closest('.btn-confirm-aprovacao-fin');
            if (btnConfirmAprovacao) {
                window.confirmarAprovacaoEletra();
                return;
            }

            const btnRejeitarDestino = e.target.closest('.btn-rejeitar-destino');
            if (btnRejeitarDestino) {
                window.rejeitarPodEletra(btnRejeitarDestino.getAttribute('data-viagem'), parseInt(btnRejeitarDestino.getAttribute('data-index')));
                return;
            }
        });

        container.appendChild(wrapper);
    } catch (e) {
        console.error(e);
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro crítico ao carregar a fila de compliance de fretes.</div>';
    }
}

// ============================================================================
// TASK 6.2: EXECUÇÃO FINANCEIRA - APROVAÇÃO PARCIAL/TOTAL OU REJEIÇÃO (ROLLBACK)
// ============================================================================
window.abrirModalAprovacaoPod = async function(id_viagem) {
    try {
        const docSnap = await db.collection('viagens').doc(id_viagem).get();
        const viagem = docSnap.data();
        
        document.getElementById('ap-pod-oe-display').innerText = viagem.oe || id_viagem;
        document.getElementById('ap-pod-viagem').value = id_viagem;

        let htmlDestinos = viagem.paradas.map((p, idx) => {
            // Permite carregar destinos Concluídos ou já Rejeitados anteriormente para reanálise visual
            if (p.status !== 'CONCLUÍDO' && p.status !== 'CANHOTO REJEITADO') return ''; 
            
            let checkNFs = '';
            if (p.status === 'CONCLUÍDO' && p.comprovanteUrl) {
                checkNFs = (p.nfsEvidenciadas || []).map(nf => `
                    <label style="display:flex; align-items:center; gap:8px; margin-top:5px; cursor:pointer; margin-left:10px;">
                        <input type="checkbox" class="chk-aprov-nf-${idx}" value="${nf}" checked style="transform:scale(1.1);">
                        <span style="color:#ccc; font-size:0.8rem;">Aprovar pagamento da NF: <strong>${nf}</strong></span>
                    </label>
                `).join('');
                if (!checkNFs) checkNFs = `<span style="color:#888; font-size:0.75rem; margin-left:10px;">Comprovante genérico anexado (Sem separação de NFs).</span>`;
            } else if (p.status === 'CANHOTO REJEITADO') {
                checkNFs = `
                <div style="margin-left:10px; padding:8px; background:rgba(255,49,49,0.08); border:1px solid #FF3131; border-radius:4px; font-size:0.75rem; color:#FF3131;">
                    <i class="fa-solid fa-circle-exclamation"></i> <strong>Canhoto Rejeitado pelo Financeiro</strong>. Aguardando reenvio da transportadora.<br>
                    <span style="color:#aaa; display:block; margin-top:4px;">Motivo da glosa: ${p.motivoRejeicaoPod || 'Não informado'}</span>
                </div>`;
            }

            let botaoRejeitarDestino = (p.status === 'CONCLUÍDO' && p.comprovanteUrl) 
                ? `<button class="mark-btn btn-rejeitar-destino" data-viagem="${id_viagem}" data-index="${idx}" style="border-color:#FF3131; color:#FF3131; font-size:0.65rem; padding:4px 8px; font-weight:bold;">
                    <i class="fa-solid fa-rectangle-xmark"></i> REJEITAR CANHOTO
                   </button>`
                : '';

            let linkArquivo = p.comprovanteUrl 
                ? `<a href="${p.comprovanteUrl}" target="_blank" style="background:#00D4FF; color:black; padding:4px 8px; font-size:0.75rem; font-weight:bold; border-radius:3px; text-decoration:none;"><i class="fa-solid fa-eye"></i> Ver Canhoto (POD)</a>`
                : (p.comprovanteRejeitadoUrl ? `<a href="${p.comprovanteRejeitadoUrl}" target="_blank" style="color:#FF3131; font-size:0.75rem; text-decoration:none; font-weight:bold;"><i class="fa-solid fa-file-excel"></i> Ver Arquivo Rejeitado</a>` : '');

            return `
            <div style="background:#111418; padding:12px; border-radius:6px; border:1px solid #333; margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between; margin-bottom:8px; align-items:center; flex-wrap:wrap; gap:5px;">
                    <div>
                        <strong style="color:var(--eletra-orange); font-size:0.9rem;">${idx + 1}º Destino: ${p.clienteNome || 'Cliente'}</strong>
                        <br><span style="font-size:0.7rem; color:#888;">Rota: ${p.cidade || ''}/${p.estado || ''} | Doc: ${p.notaFiscal || p.notasFiscais || '-'}</span>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        ${linkArquivo}
                        ${botaoRejeitarDestino}
                    </div>
                </div>
                ${checkNFs}
            </div>`;
        }).join('');

        document.getElementById('ap-pod-lista').innerHTML = htmlDestinos || '<p style="color:#888; text-align:center; padding:10px;">Nenhum comprovante disponível nesta rota para análise.</p>';
        
        document.getElementById('modal-backdrop').style.display = 'block';
        document.getElementById('modal-aprovar-pod').style.display = 'block';
    } catch (e) {
        console.error(e);
        if (typeof notify === 'function') notify("Erro ao ler dados da auditoria.", "error");
    }
}

window.confirmarAprovacaoEletra = async function() {
    if (!confirm("Confirmar a aprovação das NFs selecionadas?\nEsta ação encerrará a auditoria e enviará o frete para a fila de faturamento definitivo.")) return;
    
    const id_viagem = document.getElementById('ap-pod-viagem').value;
    const btn = document.getElementById('btn-confirm-aprovacao');
    const txtOrig = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> LIQUIDANDO...';
    btn.disabled = true;

    try {
        const dbRef = db.collection('viagens').doc(id_viagem);
        const docSnap = await dbRef.get();
        let viagem = docSnap.data();
        
        // Coleta as NFs validadas pelo analista financeiro
        viagem.paradas.forEach((p, idx) => {
            if (p.status === 'CONCLUÍDO') {
                const chks = document.querySelectorAll(`.chk-aprov-nf-${idx}`);
                let aprovadas = [];
                chks.forEach(chk => { if (chk.checked) aprovadas.push(chk.value); });
                p.nfsAprovadasPelaEletra = aprovadas;
            }
        });

        let agoraISO = new Date().toISOString();
        
        await dbRef.update({
            paradas: viagem.paradas,
            statusTracking: 'LIBERADO PARA FATURAMENTO', // Destrava a medição e encerra a jornada
            dataUltimoStatus: agoraISO,
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: agoraISO,
                usuario: window.CURRENT_USER.name,
                evento: `Compliance Financeiro: Todos os comprovantes físicos foram auditados e validados por ${window.CURRENT_USER.name}. Frete liberado para pagamento.`
            })
        });
        
        if (typeof notify === 'function') notify("Viagem aprovada com sucesso! Faturamento liberado.", "success");
        document.getElementById('modal-aprovar-pod').style.display = 'none';
        document.getElementById('modal-backdrop').style.display = 'none';
        
        // Notificação para o portal B2B do transportador
        if (typeof window.dispatchSmartNotification === 'function' && viagem.transportadoraCNPJ) {
            window.dispatchSmartNotification(`O pagamento do frete da OE ${viagem.oe || id_viagem} foi AUTORIZADO pelo financeiro da Eletra.`, 'GERAL', 'POD_APROVADO');
        }

        window.renderFinanceiro(document.getElementById('workspace'));
    } catch (e) {
        console.error(e);
        if (typeof notify === 'function') notify("Falha ao salvar liberação de faturamento.", "error");
    } finally {
        btn.innerHTML = txtOrig;
        btn.disabled = false;
    }
}

window.rejeitarPodEletra = async function(id_viagem, indexParada) {
    const motivo = prompt("CONTESTAÇÃO DE COMPROVANTE:\nInforme detalhadamente a causa da rejeição do canhoto (Ex: Assinatura ilegível, foto cortada, documento invertido):");
    if (motivo === null) return; 
    if (motivo.trim() === "") {
        if (typeof notify === 'function') notify("A justificativa é obrigatória para rejeitar comprovantes.", "error");
        return;
    }

    try {
        const dbRef = db.collection('viagens').doc(id_viagem);
        const docSnap = await dbRef.get();
        let viagem = docSnap.data();

        const p = viagem.paradas[indexParada];
        const urlInvalida = p.comprovanteUrl;

        // TRAJETÓRIA DO CANHOTO: Altera o status para 'CANHOTO REJEITADO' e preserva a evidência antiga para auditoria
        p.status = 'CANHOTO REJEITADO';
        p.comprovanteRejeitadoUrl = urlInvalida; // Rastro imutável do documento incorreto
        p.comprovanteUrl = null; // Limpa o campo principal para liberar um novo upload
        p.motivoRejeicaoPod = motivo;

        // ROLLBACK OPERACIONAL: A viagem inteira regride para 'EM TRÂNSITO' para abrir o botão de upload no celular do motorista
        let agoraISO = new Date().toISOString();
        
        await dbRef.update({
            paradas: viagem.paradas,
            statusTracking: 'EM TRÂNSITO', // Cancela o estado de retenção financeira
            dataUltimoStatus: agoraISO,
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: agoraISO,
                usuario: window.CURRENT_USER.name,
                evento: `❌ CANHOTO REJEITADO no Cliente ${indexParada + 1} (${p.clienteNome}). Motivo: ${motivo}. Status da viagem retornado para EM TRÂNSITO.`
            })
        });

        if (typeof notify === 'function') notify("Canhoto recusado! A Ordem foi devolvida para reenvio da transportadora.", "warning");
        
        // Alerta Crítico instantâneo enviado para a transportadora via barramento interno
        if (typeof window.dispatchSmartNotification === 'function') {
            window.dispatchSmartNotification(`URGENTE: Canhoto da OE ${viagem.oe} no cliente ${p.clienteNome} foi REJEITADO pelo financeiro: ${motivo}. Envie uma nova imagem limpa.`, 'Ocorrência', 'CRÍTICO');
        }

        // Atualiza o modal na hora para refletir a nova árvore de status
        window.abrirModalAprovacaoPod(id_viagem);
    } catch (e) {
        console.error(e);
        if (typeof notify === 'function') notify("Erro ao processar glosa documental.", "error");
    }
}