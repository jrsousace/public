export const name = 'MONITORAMENTO';

/* ==========================================================================
   WAKE LOCK API E TIMER DE INATIVIDADE (IDLE REFRESH)  
   ========================================================================== */
let wakeLock = null;
let monitorIdleTimer = null;
const IDLE_TIMEOUT = 120000; // 2 minutos (pode mudar para 60000 se quiser 1 min na TV)

async function ativarModoTelaSempreLigada() {
    if ('wakeLock' in navigator) {
        try {
            wakeLock = await navigator.wakeLock.request('screen');
        } catch (err) { console.warn("Erro Wake Lock:", err); }
    }
}

document.addEventListener('visibilitychange', async () => {
    if (wakeLock !== null && document.visibilityState === 'visible') {
        const workspace = document.getElementById('workspace');
        // CORREÇÃO: Busca por um ID que realmente existe na tela renderizada
        if (workspace && workspace.innerHTML.includes('mon-inbound')) await ativarModoTelaSempreLigada();
    }
});

function resetMonitorIdleTimer() {
    const workspace = document.getElementById('workspace');

    // Verificação robusta se o monitor está ativo
    if (!workspace || !workspace.classList.contains('monitor-active')) {
        if (monitorIdleTimer) clearTimeout(monitorIdleTimer);
        return;
    }

    const modalBackdrop = document.getElementById('modal-backdrop');
    const statusModal = document.getElementById('status-modal');
    const isModalAberto = (modalBackdrop && modalBackdrop.style.display === 'block') || (statusModal && statusModal.style.display === 'block');

    if (isModalAberto) {
        if (monitorIdleTimer) clearTimeout(monitorIdleTimer);
        return;
    }

    clearTimeout(monitorIdleTimer);
    monitorIdleTimer = setTimeout(() => {
        const currentWorkspace = document.getElementById('workspace');
        if (currentWorkspace && currentWorkspace.classList.contains('monitor-active')) {
            if (typeof window.renderMonitor === 'function') {
                window.renderMonitor(currentWorkspace, true);
            }
        }
    }, IDLE_TIMEOUT);
}

if (!window.monitorInteractionAttached) {
    ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'].forEach(evento => {
        document.addEventListener(evento, resetMonitorIdleTimer);
    });
    window.monitorInteractionAttached = true;
}

export function init() {
    console.log('Módulo MONITORAMENTO inicializado e funções globais vinculadas.');
    window.renderMonitor = renderMonitor;
    window.updateMonitorDate = updateMonitorDate;
    window.quickStatusUpdate = quickStatusUpdate;
    window.openAnomaliaModal = openAnomaliaModal;
    window.closeStatusModal = closeStatusModal;
    window.confirmAnomalia = confirmAnomalia;
    window.renderOcorrencias = renderOcorrencias;
    window.renderDiarioDeBordo = renderDiarioDeBordo;
    window.renderGestaoCanhotos = renderGestaoCanhotos;
    window.openAsnModal = openAsnModal;
}

window.openAsnModal = function (idsString) {
    const modalId = 'modal-asn-input';
    let modal = document.getElementById(modalId);

    // Helper function to add a new ASN input field
    const addAsnInput = () => {
        const container = document.getElementById('asn-inputs-container');
        if (!container) return;
        const inputGroup = document.createElement('div');
        inputGroup.style.cssText = "display:flex; gap:5px; margin-bottom:5px; align-items:center;";
        inputGroup.innerHTML = `
            <input type="text" class="asn-input-field" placeholder="Digite os 33 dígitos do ASN" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px;" maxlength="33">
            <button type="button" class="mark-btn btn-remove-asn" style="border-color:#FF3131; color:#FF3131; padding: 0 10px; height: 30px;" title="Remover ASN"><i class="fa-solid fa-trash"></i></button>
        `;
        container.appendChild(inputGroup);
        inputGroup.querySelector('.btn-remove-asn').addEventListener('click', (e) => {
            e.preventDefault();
            if (container.childElementCount > 1) {
                inputGroup.remove();
            } else {
                notify("Pelo menos um campo de ASN deve permanecer.", "info");
            }
        });
    };

    if (!modal) {
        const modalHtml = `
            <div id="${modalId}" style="display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:var(--bg-asfalto); padding:25px; border-radius:8px; border:1px solid var(--eletra-aqua); z-index:9999; width:90%; max-width:450px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
                <h3 style="color:var(--eletra-aqua); margin-bottom:15px;"><i class="fa-solid fa-barcode"></i> Informar ASN (Advance Shipping Notice)</h3>
                <p style="color:#aaa; font-size:0.85rem; margin-bottom:20px;">Digite o(s) código(s) ASN de 33 dígitos fornecido(s). Se não houver ASN para esta entrega, clique em "Pular".</p>
                <input type="hidden" id="asn-ids-string">
                <div id="asn-inputs-container" class="form-row-col" style="margin-bottom:10px;">
                    <!-- ASN inputs will be added here -->
                </div>
                <button id="btn-add-asn" class="mark-btn" style="font-size:0.7rem; padding: 4px 8px; margin-bottom:20px;"><i class="fa-solid fa-plus"></i> Adicionar ASN</button>
                <div style="display:flex; justify-content:flex-end; gap:10px;">
                    <button id="btn-pular-asn" class="mark-btn action">PULAR</button>
                    <button id="btn-ok-asn" class="mark-btn action apply" style="border-color:#39FF14; color:#39FF14;">OK</button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        modal = document.getElementById(modalId);

        document.getElementById('btn-add-asn').addEventListener('click', addAsnInput);

        document.getElementById('btn-ok-asn').addEventListener('click', async () => {
            const ids = document.getElementById('asn-ids-string').value;
            const asnInputs = document.querySelectorAll('.asn-input-field');
            const asns = Array.from(asnInputs).map(input => input.value.trim()).filter(asn => asn);

            if (asns.length === 0) {
                notify("Nenhum código ASN foi inserido. Clique em PULAR se não houver código.", "warning");
                return;
            }

            for (const asn of asns) {
                if (asn.length !== 33) {
                    notify(`O ASN "${asn.substring(0, 10)}..." é inválido. Deve ter 33 dígitos.`, "error");
                    return;
                }
            }

            const asnString = asns.join(', ');

            const res = await StorageManager.updateStatusBatch(ids.split(','), 'ENTRADA', "", "", asnString);
            if (res.success) {
                notify(`Status atualizado para ENTRADA!`);
                modal.style.display = 'none';
                document.getElementById('modal-backdrop').style.display = 'none';
                renderMonitor(document.getElementById('workspace'));
            } else {
                notify("Erro ao atualizar status.", "error");
            }
        });

        document.getElementById('btn-pular-asn').addEventListener('click', async () => {
            const ids = document.getElementById('asn-ids-string').value;
            const res = await StorageManager.updateStatusBatch(ids.split(','), 'ENTRADA', "", "", ""); // Empty ASN
            if (res.success) {
                notify(`Status atualizado para ENTRADA!`);
                modal.style.display = 'none';
                document.getElementById('modal-backdrop').style.display = 'none';
                renderMonitor(document.getElementById('workspace'));
            } else {
                notify("Erro ao atualizar status.", "error");
            }
        });
    }

    document.getElementById('asn-ids-string').value = idsString;
    // Clear previous inputs and add a fresh one
    const container = document.getElementById('asn-inputs-container');
    if (container) container.innerHTML = '';
    addAsnInput();

    document.getElementById('modal-backdrop').style.display = 'block';
    modal.style.display = 'block';
}

/* --- MÓDULO MONITORAMENTO (TORRE DE CONTROLE - SEPARADA INBOUND/OUTBOUND) --- */
async function renderMonitor(container, isSilencioso = false) {
    if (!isSilencioso) {
        container.classList.add('monitor-active'); // Adiciona classe para controle do timer
        container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Torre de Controle...</div>';
    }
    const filterDate = window.currentMonitorDate || SYSTEM_DATE_STR;
    window.currentMonitorDate = filterDate;
    // NOVA ESTRUTURA: Inbound lê Agendamentos, Outbound lê Viagens reais (Rotas)
    const [allAppts, allViagens] = await Promise.all([
        StorageManager.getAppointments(),
        StorageManager.getViagens()
    ]);

    const dailyAppts = allAppts.filter(a => a.date === filterDate).sort((a, b) => a.time.localeCompare(b.time));

    // 1. SEPARAÇÃO ESTRITA DE FLUXOS
    const inboundAppts = dailyAppts.filter(a => a.tipoFluxo === 'INBOUND' || !a.tipoFluxo);

    const calcRealEnd = (timeStr) => {
        let [h, m] = timeStr.split(':').map(Number);
        m += 10; if (m >= 60) { h++; m -= 60; }
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };
    // ---------------------------------------------------------
    // 2. PROCESSAMENTO INBOUND (RECEPÇÃO) - MANTIDO 100% INTACTO
    // ---------------------------------------------------------
    const groupedIn = {};
    inboundAppts.forEach(a => {
        const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`;
        if (!groupedIn[key]) {
            groupedIn[key] = { // Adicionado horaEntrada para consistência
                ids: [], timeStart: a.time, timeEnd: a.time, details: a.details,
                location: a.location, userName: a.userName, status: a.status || 'AGENDADO',
                statusObs: a.statusObs || '', motivoOcorrencia: a.motivoOcorrencia || '',
                asn: a.asn || ''
            };
        }
        groupedIn[key].ids.push(a.id_doc);
        if (a.time < groupedIn[key].timeStart) groupedIn[key].timeStart = a.time;
        if (a.time > groupedIn[key].timeEnd) groupedIn[key].timeEnd = a.time;
        if (a.horaEntrada) groupedIn[key].horaEntrada = a.horaEntrada;
        if (a.asn) groupedIn[key].asn = a.asn;
    });
    let countIn = { agendado: 0, patio: 0, fim: 0, ocorrencia: 0 };
    let rowsIn = Object.values(groupedIn).map(g => {
        let status = g.status || 'AGENDADO';
        const realEndTime = calcRealEnd(g.timeEnd);
        if (status === 'AGENDADO') {
            if (filterDate < SYSTEM_DATE_STR) status = 'ATRASADO';
            else if (filterDate === SYSTEM_DATE_STR) {
                const now = new Date();
                const currentTime = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
                if (realEndTime < currentTime) status = 'ATRASADO';
            }
        }
        let statusColor = '#aaa';
        if (status === 'AGENDADO') { countIn.agendado++; statusColor = 'var(--eletra-aqua)'; } // Adicionado 'ENTRADA' à contagem do pátio
        else if (status === 'CHEGOU' || status === 'EM DESCARGA') { countIn.patio++; statusColor = 'var(--eletra-orange)'; }
        else if (status === 'FINALIZADO') { countIn.fim++; statusColor = '#39FF14'; }
        else if (status === 'ATRASADO' || status === 'ANOMALIA') { countIn.ocorrencia++; statusColor = '#FF3131'; }
        let timeWindow = `${g.timeStart} às ${realEndTime}`;
        let idsString = g.ids.join(',');

        // ---> PASSO 4 CORRIGIDO: REGRA DE URGÊNCIA <---
        const obsLower = (g.details.obs || '').toLowerCase();
        const isUrgente = obsLower.includes('urgente') || obsLower.includes('importante');

        let rowStyle = "border-bottom:1px solid #333; text-align:center;";
        let alertIcon = "";

        if (isUrgente) {
            rowStyle = "border-bottom:1px solid #333; text-align:center; background:rgba(255, 49, 49, 0.15); border-left:4px solid #FF3131;";
            alertIcon = `<i class="fa-solid fa-triangle-exclamation fa-beat" style="color:#FF3131; font-size:1.2rem; margin-right:5px;" title="CARGA URGENTE!"></i>`;
        }

        let asnHtml = g.asn ? `<br><strong style="color:var(--eletra-aqua); font-size:0.7rem;">ASN: ${g.asn}</strong>` : '';

        return `
        <tr style="${rowStyle}">
            <td style="padding:10px; font-weight:bold; color:var(--eletra-aqua); font-size:1.1rem; white-space:nowrap;">
                ${alertIcon}<br>${timeWindow}<br>
                <span style="font-size:0.7rem; color:#888;">Comp: ${g.details.comprador || '-'} | Sol: ${g.details.solicitante || '-'}</span>
            </td>
            <td>
                <span style="font-weight:bold; color:white;">${g.details.fornecedor || 'Não Informado'}</span><br>
                <span style="font-size:0.7rem; color:#888;">PO: ${g.details.poMat} | NF: ${g.details.nf}</span>
            </td>
            <td>
                <span style="font-weight:bold; color:var(--eletra-orange);">${g.details.transp || 'Não Informada'}</span><br>
                <span style="font-size:0.7rem; color:#888;">Veículo: ${g.details.tipoVeiculo || '-'}</span>
            </td>
            <td style="font-size: 0.75rem; color: #ddd; max-width: 150px; text-align: left;">
                ${g.details.obs ? g.details.obs : '<span style="color:#555; font-style:italic;">Sem observações</span>'}
                ${asnHtml}
            </td>
            <td>${g.location}</td>
            <td>
                <span style="border: 1px solid ${statusColor}; color: ${statusColor}; padding: 4px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: bold;">${status}</span>
                ${g.motivoOcorrencia ? `<br><span style="font-size:0.65rem; color:#FF8200; margin-top:4px; display:block;">Motivo: ${g.motivoOcorrencia}</span>` : ''}
                ${g.statusObs ? `<span style="font-size:0.65rem; color:#888; margin-top:2px; display:block;">Obs: ${g.statusObs}</span>` : ''}
            </td>
            <td>
                <div style="display: flex; gap: 5px; justify-content: center; flex-wrap: wrap; width: 100%; max-width: 170px; margin: 0 auto;">
                    <button class="mark-btn btn-quick-status" data-ids="${idsString}" data-status="CHEGOU" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px; font-size:0.6rem; flex: 1 1 45%;">CHEGADA</button>
                    <button class="mark-btn btn-quick-status" data-ids="${idsString}" data-status="ENTRADA" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua); padding:4px; font-size:0.6rem; flex: 1 1 45%;">ENTRADA</button>
                    <button class="mark-btn btn-quick-status" data-ids="${idsString}" data-status="EM DESCARGA" style="border-color:#00D4FF; color:#00D4FF; padding:4px; font-size:0.6rem; flex: 1 1 45%;">DESCARGA</button>
                    <button class="mark-btn btn-quick-status" data-ids="${idsString}" data-status="FINALIZADO" style="border-color:#39FF14; color:#39FF14; padding:4px; font-size:0.6rem; flex: 1 1 45%;">SAÍDA</button>
                    <button class="mark-btn btn-anomalia" data-ids="${idsString}" style="border-color:#FF3131; color:#FF3131; padding:4px; font-size:0.6rem; flex: 1 1 95%;">ANOMALIA</button>
                </div>
            </td>
        </tr>`;
    }).join('');

    if (!rowsIn) rowsIn = `<tr><td colspan="7" style="text-align:center; padding:15px; font-style:italic;">Nenhum veículo de Inbound agendado para esta data.</td></tr>`;

    // ---------------------------------------------------------
    // 3. PROCESSAMENTO OUTBOUND (ESTEIRA V2 - ACORDEÃO)
    // ---------------------------------------------------------
    // Filtra as viagens que já passaram da Captação e estão ativas
    const viagensOutbound = allViagens.filter(v => v.statusTracking !== 'OE DISPONÍVEL' && v.statusTracking !== 'FRETE CAPTADO');

    let countOut = { agendado: 0, patio: 0, rota: 0, fim: 0 };

    let rowsOut = viagensOutbound.map(v => {
        let status = v.statusTracking || 'AGENDADO';

        // KPIs do Cabeçalho
        if (['AGENDADO', 'PRONTO PARA INÍCIO', 'CT-E EMITIDO'].includes(status)) countOut.agendado++;
        else if (['CHEGADA', 'EM DESCARGA', 'EM CARREGAMENTO'].includes(status)) countOut.patio++;
        else if (['EM TRÂNSITO'].includes(status)) countOut.rota++;
        else if (['FINALIZADO', 'FIM DE VIAGEM'].includes(status)) countOut.fim++;

        // REGRA DO ESCOPO FECHADO (Trava Mestra)
        let isTravaAberta = status === 'EM TRÂNSITO' || status === 'FIM DE VIAGEM';
        let opacityParadas = isTravaAberta ? '1' : '0.3';
        let pointerParadas = isTravaAberta ? 'auto' : 'none';

        // Nível 5: O Acordeão de Entregas (Corpo) - REFORMULADO
        let paradasHtml = (v.paradas || []).map((p, idx) => {
            let statusParada = p.status || 'PENDENTE';
            let corStatus = statusParada === 'CONCLUÍDO' ? '#39FF14' : (statusParada === 'ANOMALIA' ? '#FF3131' : (statusParada === 'EM DESCARGA' ? '#00D4FF' : '#aaa'));

            // Renderização da evidência e rastreabilidade por NF
            let evCanhoto = '';
            if (p.comprovanteUrl) {
                evCanhoto += `<br><a href="${p.comprovanteUrl}" target="_blank" style="color:#39FF14; font-size:0.7rem; text-decoration:none; display:inline-block; margin-top:5px;"><i class="fa-solid fa-paperclip"></i> Ver POD Anexado</a>`;
                if (p.nfsEvidenciadas && p.nfsEvidenciadas.length > 0) {
                    evCanhoto += `<br><span style="font-size:0.65rem; color:#aaa; display:block; margin-top:2px;">Enviadas: ${p.nfsEvidenciadas.join(', ')}</span>`;
                }
                if (p.nfsAprovadasPelaEletra) {
                    evCanhoto += `<span style="font-size:0.65rem; color:#FFB020; display:block;">Eletra Aprovou: ${p.nfsAprovadasPelaEletra.length > 0 ? p.nfsAprovadasPelaEletra.join(', ') : 'Nenhuma'}</span>`;
                }
            }

            // Máquina de Estados dos Botões
            let botoesAcaoStop = '';
            if (statusParada === 'PENDENTE' || statusParada === 'AGUARDANDO EM ROTA') {
                botoesAcaoStop = `<button class="mark-btn btn-update-parada" data-id="${v.id_doc}" data-idx="${idx}" data-status="CHEGADA" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px; font-size:0.6rem;">1. CHEGADA</button>`;
            } else if (statusParada === 'CHEGADA') {
                botoesAcaoStop = `<button class="mark-btn btn-update-parada" data-id="${v.id_doc}" data-idx="${idx}" data-status="EM DESCARGA" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; font-size:0.6rem;">2. INÍCIO DESCARGA</button>`;
            } else if (statusParada === 'EM DESCARGA') {
                // CHAMA O NOVO MODAL COM CHECKBOXES DAS NFs
                botoesAcaoStop = `
                    <button class="mark-btn btn-upload-pod" data-id="${v.id_doc}" data-idx="${idx}" style="border-color:#39FF14; color:#39FF14; padding:4px 8px; font-size:0.6rem;">
                        <i class="fa-solid fa-cloud-arrow-up"></i> 3. FIM DESCARGA (ANEXAR POD)
                    </button>
                `;
            }

            // Anomalia isolada por cliente
            let btnAnomalia = (statusParada !== 'CONCLUÍDO' && statusParada !== 'ANOMALIA')
                ? `<button class="mark-btn btn-anomalia-parada" data-id="${v.id_doc}" data-idx="${idx}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px; font-size:0.6rem; margin-left:5px;">ANOMALIA</button>` : '';

            return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-bottom:1px solid #222; background:rgba(255,255,255,0.02);">
                <div>
                    <span style="color:var(--eletra-orange); font-weight:bold;">${idx + 1}º Destino</span><br>
                    <span style="color:white; font-size:0.9rem;">${p.clienteNome || 'Cliente'}</span><br>
                    <span style="color:#888; font-size:0.75rem;">${p.cidade || ''}/${p.estado || ''} | NF: ${p.notaFiscal || p.notasFiscais || '-'}</span>
                </div>
                <div style="text-align:right;">
                    <span style="font-size:0.75rem; color:${corStatus}; border:1px solid ${corStatus}; padding:2px 6px; border-radius:3px; font-weight:bold;">${statusParada}</span>
                    ${evCanhoto}
                    <div style="margin-top:10px;">
                        ${botoesAcaoStop}
                        ${btnAnomalia}
                    </div>
                </div>
            </div>`;
        }).join('');

        // Validação Fim de Ciclo e Auditoria Eletra por NF
        let todasFinalizadas = v.paradas && v.paradas.length > 0 && v.paradas.every(p => p.status === 'CONCLUÍDO' || p.status === 'ANOMALIA');
        let isEletra = window.ROLE_PERMISSIONS[window.CURRENT_USER.role].level > 1;

        let btnFimViagem = '';
        if (isTravaAberta) {
            if (isEletra && v.statusTracking === 'AGUARDANDO VALIDAÇÃO POD') {
                btnFimViagem = `
                <div style="text-align:right; margin-top:15px; background:rgba(255, 176, 32, 0.1); padding:10px; border-radius:4px; border:1px dashed #FFB020;">
                    <p style="color:#FFB020; font-size:0.8rem; margin-bottom:10px;"><i class="fa-solid fa-magnifying-glass"></i> Evidências anexadas. Audite e aprove as NFs comprovadas pelo transportador.</p>
                    <button class="mark-btn btn-aprovar-pod" data-id="${v.id_doc}" style="border-color:#FFB020; color:#FFB020; font-weight:bold;"><i class="fa-solid fa-stamp"></i> AUDITAR NFs E APROVAR</button>
                </div>`;
            } else if (!isEletra && v.statusTracking === 'AGUARDANDO VALIDAÇÃO POD') {
                btnFimViagem = `<div style="text-align:right; margin-top:15px; color:#FFB020; font-size:0.8rem; font-style:italic;"><i class="fa-solid fa-clock"></i> Evidências enviadas. Aguardando auditoria da Eletra por NF para liberar o encerramento.</div>`;
            } else if (!isEletra && v.statusTracking === 'POD APROVADO') {
                btnFimViagem = `<div style="text-align:right; margin-top:15px;"><button class="mark-btn apply btn-encerrar-viagem" data-id="${v.id_doc}" style="border-color:#39FF14; color:#39FF14;"><i class="fa-solid fa-flag-checkered"></i> ENCERRAR VIAGEM / OPERAÇÃO</button></div>`;
            }
        }

        // Nível 4: Cabeçalho do Acordeão (Doca Eletra)
        return `
        <div class="card" style="margin-bottom:15px; padding:0; overflow:hidden; border-color:var(--border-color);">
            <div class="acc-toggle" data-target="acc-${v.id_doc}" style="background:#1A1D21; padding:15px; display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
                <div>
                    <strong style="color:var(--eletra-aqua); font-size:1.15rem;"><i class="fa-solid fa-truck-fast"></i> OE-${(v.oe || '').substring(0, 6).toUpperCase()}</strong>
                    <span style="margin-left:10px; font-size:0.8rem; color:#aaa;">Transp: <strong style="color:white;">${v.transportadora || '-'}</strong> | Placa: <strong style="color:white;">${v.placa || '-'}</strong></span><br>
                    <span style="font-size:0.75rem; color:var(--text-silver); font-weight:bold; border:1px solid #555; padding:2px 6px; border-radius:3px; margin-top:8px; display:inline-block;">Status Doca: ${status}</span>
                </div>
                <div style="display:flex; gap:5px;" class="outbound-mestre-actions" data-id="${v.id_doc}">
                    <button class="mark-btn btn-mestre-status" data-status="CHEGADA" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:6px 10px; font-size:0.7rem;">CHEGADA</button>
                    <button class="mark-btn btn-mestre-status" data-status="EM CARREGAMENTO" style="border-color:#00D4FF; color:#00D4FF; padding:6px 10px; font-size:0.7rem;">CARREG.</button>
                    <button class="mark-btn apply btn-mestre-largada" style="border-color:#39FF14; color:#39FF14; padding:6px 10px; font-size:0.7rem; font-weight:bold;"><i class="fa-solid fa-truck-arrow-right"></i> LARGADA</button>
                    <button class="mark-btn btn-mestre-anomalia" style="border-color:#FF3131; color:#FF3131; padding:6px 10px; font-size:0.7rem;">ANOMALIA</button>
                </div>
            </div>

            <div id="acc-${v.id_doc}" style="display:none; padding:15px; background:var(--bg-petroleo); border-top:1px solid var(--border-color);">
                <div style="margin-bottom:15px; color:#aaa; font-size:0.8rem; border-bottom:1px dashed #333; padding-bottom:10px;">
                    <i class="fa-solid fa-lock" style="color:${isTravaAberta ? '#39FF14' : '#FF3131'};"></i>
                    ${isTravaAberta ? 'Escopo fechado. Destinos destravados para monitoramento em rota.' : 'Destinos inativos. Aguarde a conclusão da operação na Doca e o acionamento da LARGADA.'}
                </div>
                <div style="opacity:${opacityParadas}; pointer-events:${pointerParadas}; transition:0.3s;">
                    ${paradasHtml}
                    ${btnFimViagem}
                </div>
            </div>
        </div>`;
    }).join('');

    if (!rowsOut) rowsOut = `<div style="text-align:center; padding:30px; color:#888; font-style:italic;">Nenhuma execução Outbound no momento. As Viagens aparecerão aqui após o agendamento.</div>`;

    // ---------------------------------------------------------
    // 4. RENDERIZAÇÃO DA INTERFACE FINAL (Abas Independentes)
    // ---------------------------------------------------------
    const template = document.getElementById('tpl-monitor');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-monitor não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);

    const inputDate = clone.getElementById('monitor-date');
    if (inputDate) inputDate.value = filterDate;

    clone.getElementById('count-in-agendado').textContent = countIn.agendado;
    clone.getElementById('count-in-patio').textContent = countIn.patio;
    clone.getElementById('count-in-fim').textContent = countIn.fim;
    clone.getElementById('count-in-ocorrencia').textContent = countIn.ocorrencia;

    clone.getElementById('count-out-agendado').textContent = countOut.agendado;
    clone.getElementById('count-out-patio').textContent = countOut.patio;
    clone.getElementById('count-out-rota').textContent = countOut.rota;
    clone.getElementById('count-out-fim').textContent = countOut.fim;

    clone.getElementById('tbody-mon-inbound').innerHTML = rowsIn;
    clone.getElementById('outbound-accordion-container').innerHTML = rowsOut;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function (e) {
        const tabBtn = e.target.closest('.tab-btn');
        if (tabBtn) {
            const targetId = tabBtn.getAttribute('data-target');
            if (targetId) {
                const propsContainer = tabBtn.closest('.props-container');
                propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                const target = document.getElementById(targetId);
                if (target) target.classList.add('active');
                tabBtn.classList.add('active');
            }
            return;
        }

        if (e.target.closest('#btn-atualizar-monitor')) {
            window.updateMonitorDate();
            return;
        }

        const btnQuickStatus = e.target.closest('.btn-quick-status');
        if (btnQuickStatus) {
            window.quickStatusUpdate(btnQuickStatus.getAttribute('data-ids'), btnQuickStatus.getAttribute('data-status'));
            return;
        }

        const btnAnomalia = e.target.closest('.btn-anomalia');
        if (btnAnomalia) {
            window.openAnomaliaModal(btnAnomalia.getAttribute('data-ids'));
            return;
        }

        const btnCancelAnomalia = e.target.closest('#btn-cancel-anomalia');
        if (btnCancelAnomalia) {
            window.closeStatusModal();
            return;
        }

        const btnConfirmAnomalia = e.target.closest('#btn-confirm-anomalia');
        if (btnConfirmAnomalia) {
            window.confirmAnomalia();
            return;
        }

        const accToggle = e.target.closest('.acc-toggle');
        if (accToggle) {
            if (!e.target.closest('.mark-btn')) {
                const targetId = accToggle.getAttribute('data-target');
                const el = document.getElementById(targetId);
                if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
            }
            return;
        }

        const btnMestreStatus = e.target.closest('.btn-mestre-status');
        if (btnMestreStatus) {
            const parent = btnMestreStatus.closest('.outbound-mestre-actions');
            window.atualizarMestreOutbound(parent.getAttribute('data-id'), btnMestreStatus.getAttribute('data-status'));
            return;
        }

        const btnMestreLargada = e.target.closest('.btn-mestre-largada');
        if (btnMestreLargada) {
            const parent = btnMestreLargada.closest('.outbound-mestre-actions');
            window.largadaOutbound(parent.getAttribute('data-id'));
            return;
        }

        const btnMestreAnomalia = e.target.closest('.btn-mestre-anomalia');
        if (btnMestreAnomalia) {
            const parent = btnMestreAnomalia.closest('.outbound-mestre-actions');
            window.anomaliaMestreOutbound(parent.getAttribute('data-id'));
            return;
        }

        const btnUpdateParada = e.target.closest('.btn-update-parada');
        if (btnUpdateParada) {
            window.atualizarParadaOutbound(btnUpdateParada.getAttribute('data-id'), btnUpdateParada.getAttribute('data-idx'), btnUpdateParada.getAttribute('data-status'));
            return;
        }

        const btnUploadPod = e.target.closest('.btn-upload-pod');
        if (btnUploadPod) {
            window.abrirModalUploadPod(btnUploadPod.getAttribute('data-id'), btnUploadPod.getAttribute('data-idx'));
            return;
        }

        const btnAnomaliaParada = e.target.closest('.btn-anomalia-parada');
        if (btnAnomaliaParada) {
            window.anomaliaParadaOutbound(btnAnomaliaParada.getAttribute('data-id'), btnAnomaliaParada.getAttribute('data-idx'));
            return;
        }

        const btnAprovarPod = e.target.closest('.btn-aprovar-pod');
        if (btnAprovarPod) {
            window.abrirModalAprovacaoPod(btnAprovarPod.getAttribute('data-id'));
            return;
        }

        const btnEncerrarViagem = e.target.closest('.btn-encerrar-viagem');
        if (btnEncerrarViagem) {
            window.finalizarViagemOutbound(btnEncerrarViagem.getAttribute('data-id'));
            return;
        }

        if (e.target.closest('#btn-cancel-upload-pod')) {
            document.getElementById('modal-upload-pod').style.display = 'none';
            document.getElementById('modal-backdrop').style.display = 'none';
            return;
        }

        if (e.target.closest('#btn-confirm-upload')) {
            window.confirmarUploadPod();
            return;
        }

        if (e.target.closest('#btn-cancel-aprovar-pod')) {
            document.getElementById('modal-aprovar-pod').style.display = 'none';
            document.getElementById('modal-backdrop').style.display = 'none';
            return;
        }

        if (e.target.closest('#btn-confirm-aprovacao')) {
            window.confirmarAprovacaoEletra();
            return;
        }
    });

    wrapper.addEventListener('keydown', function (e) {
        if (e.target.id === 'monitor-date' && e.key === 'Enter') {
            window.updateMonitorDate();
        }
    });

    wrapper.addEventListener('focusout', function (e) {
        if (e.target.id === 'monitor-date') {
            window.updateMonitorDate();
        }
    });

    container.appendChild(wrapper);
    resetMonitorIdleTimer();
    if (!isSilencioso) {
        ativarModoTelaSempreLigada();
    }
}

function updateMonitorDate() {
    const dateInput = document.getElementById('monitor-date');
    if (!dateInput) return;
    let newDate = dateInput.value;
    if (!newDate) {
        newDate = SYSTEM_DATE_STR;
        notify("Data inválida. Retornando para a visão de hoje.", "info");
    }
    window.currentMonitorDate = newDate;
    renderMonitor(document.getElementById('workspace'));
}

async function quickStatusUpdate(idsString, newStatus) {
    const id_docs = idsString.split(',');
    try {
        const snap = await db.collection('agendamentos').doc(id_docs[0]).get();
        if (snap.exists) {
            const currentStatus = snap.data().status || 'AGENDADO';

            if (newStatus === 'ENTRADA') {
                if (currentStatus !== 'CHEGOU') {
                    notify("A ENTRADA só pode ser registrada se a CHEGADA foi apontada.", "error");
                    return;
                }
                window.openAsnModal(idsString);
                return;
            }

            if (newStatus === 'EM DESCARGA' && currentStatus !== 'ENTRADA') {
                notify("A Descarga só pode ser iniciada se a ENTRADA foi apontada.", "error");
                return;
            }
            if (newStatus === 'FINALIZADO' && currentStatus !== 'EM DESCARGA') { // Mantido
                notify("A Saída só pode ser apontada após o início da DESCARGA.", "error");
                return;
            }
        }
    } catch (e) { }
    if (!confirm(`Confirma o apontamento de: ${newStatus}?`)) return;
    const res = await StorageManager.updateStatusBatch(id_docs, newStatus, "", "");
    if (res.success) {
        notify(`Status atualizado para ${newStatus}!`);
        renderMonitor(document.getElementById('workspace'));
    } else {
        notify("Erro ao atualizar status.", "error");
    }
}

async function openAnomaliaModal(idsString) {
    const id_docs = idsString.split(',');
    try {
        const snap = await db.collection('agendamentos').doc(id_docs[0]).get();
        if (snap.exists && snap.data().status === 'FINALIZADO') {
            notify("Carga já expedida (SAÍDA). Não é mais possível apontar anomalia.", "error");
            return;
        }
    } catch (e) { }
    document.getElementById('modal-id-doc').value = idsString;
    document.getElementById('modal-motivo').value = "";
    document.getElementById('modal-obs').value = "";
    document.getElementById('modal-backdrop').style.display = 'block';
    document.getElementById('status-modal').style.display = 'block';
}

function closeStatusModal() {
    document.getElementById('modal-backdrop').style.display = 'none';
    document.getElementById('status-modal').style.display = 'none';
}

async function confirmAnomalia() {
    const idsString = document.getElementById('modal-id-doc').value;
    const motivo = document.getElementById('modal-motivo').value;
    const obs = document.getElementById('modal-obs').value.trim();

    if (!motivo) {
        notify("Atenção: É obrigatório apontar a causa raiz da anomalia!", "error");
        document.getElementById('modal-motivo').focus();
        return;
    }
    const id_docs = idsString.split(',');
    try {
        const snap = await db.collection('agendamentos').doc(id_docs[0]).get();
        if (snap.exists) {
            const ag = snap.data();
            const criadorId = ag.userId;
            const ref = ag.details.poMat || ag.details.oe || 'Documento';
            let categoriaAnomalia = 'CRITICA';
            const exters = ["Atraso", "No-show", "Motorista sem EPI", "Veículo inadequado", "Fila por atraso"];
            const fiscais = ["PO/OE divergente", "NF divergente", "Documento divergente"];
            const opers = ["Divergência na conferência", "Carga avariada"];
            if (exters.includes(motivo)) categoriaAnomalia = 'EXTERNALIDADE';
            else if (fiscais.includes(motivo)) categoriaAnomalia = 'FISCAL';
            else if (opers.includes(motivo)) categoriaAnomalia = 'OPERACIONAL';
            if (typeof window.dispatchSmartNotification === 'function') {
                await window.dispatchSmartNotification(`Anomalia gerada (${ref}): ${motivo}`, 'ANOMALIA', categoriaAnomalia, criadorId);
            }
        }
    } catch (e) {
        console.error("Erro ao enviar notificação: ", e);
    }
    const res = await StorageManager.updateStatusBatch(id_docs, 'ANOMALIA', obs, motivo);
    if (res.success) {
        notify(`Anomalia registrada com sucesso!`, "success");
        closeStatusModal();
        renderMonitor(document.getElementById('workspace'));
    } else {
        notify("Erro ao registrar anomalia.", "error");
    }
}

/* =========================================
   MÓDULO: OCORRÊNCIAS (BUCKET LIST)
   ========================================= */
async function renderOcorrencias(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Procurando anomalias na base...</div>';
    const allAppts = await StorageManager.getAppointments();
    const anomalias = allAppts.filter(a => a.status === 'ANOMALIA' || a.anomaliaTratada === true);
    const groupedAnomalias = {};
    anomalias.forEach(a => {
        const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`;
        if (!groupedAnomalias[key]) {
            groupedAnomalias[key] = {
                ids: [], timeStart: a.time, timeEnd: a.time, date: a.date, details: a.details,
                tipoFluxo: a.tipoFluxo, motivoOcorrencia: a.motivoOcorrencia, statusObs: a.statusObs,
                anomaliaTratada: a.anomaliaTratada, planoAcao: a.planoAcao,
                anomaliaCriadaPor: a.anomaliaCriadaPor || a.statusUpdatedBy || 'Sistema',
                anomaliaCriadaEm: a.anomaliaCriadaEm || a.statusUpdatedAt || a.timestamp,
                anomaliaTratadaPor: a.anomaliaTratadaPor,
                anomaliaTratadaEm: a.anomaliaTratadaEm
            };
        }
        groupedAnomalias[key].ids.push(a.id_doc);
        if (a.time < groupedAnomalias[key].timeStart) groupedAnomalias[key].timeStart = a.time;
        if (a.time > groupedAnomalias[key].timeEnd) groupedAnomalias[key].timeEnd = a.time;
        if (a.anomaliaTratada) {
            groupedAnomalias[key].anomaliaTratada = true;
            groupedAnomalias[key].planoAcao = a.planoAcao;
            groupedAnomalias[key].anomaliaTratadaPor = a.anomaliaTratadaPor;
            groupedAnomalias[key].anomaliaTratadaEm = a.anomaliaTratadaEm;
        }
    });
    const calcRealEnd = (timeStr) => {
        let [h, m] = timeStr.split(':').map(Number);
        m += 10; if (m >= 60) { h++; m -= 60; }
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };
    const groupedArray = Object.values(groupedAnomalias);
    const pendentes = groupedArray.filter(g => !g.anomaliaTratada).sort((a, b) => new Date(b.date) - new Date(a.date));
    const tratadas = groupedArray.filter(g => g.anomaliaTratada).sort((a, b) => new Date(b.planoAcao.timestamp) - new Date(a.planoAcao.timestamp));

    const compradoresUnicos = [...new Set(groupedArray.map(g => g.details.comprador).filter(Boolean))].sort();
    const solicitantesUnicos = [...new Set(groupedArray.map(g => g.details.solicitante).filter(Boolean))].sort();
    const autoresUnicos = [...new Set(groupedArray.map(g => g.anomaliaCriadaPor).filter(Boolean))].sort();

    const buildDiarioDeBordo = (g) => `
        <div style="background: rgba(255, 255, 255, 0.05); padding: 10px 15px; border-radius: 4px; border-left: 3px solid #888; margin-bottom: 15px; font-size: 0.8rem;">
            <h5 style="color: #aaa; margin-bottom: 8px; text-transform: uppercase;"><i class="fa-solid fa-clock-rotate-left"></i> Diário de Bordo (Timeline)</h5>
            <div style="margin-bottom: ${g.anomaliaTratada ? '10px' : '0'};">
                <span style="color: #FF3131;">🔴 [${new Date(g.anomaliaCriadaEm).toLocaleString('pt-BR')}]</span> Anomalia aberta por <strong>${g.anomaliaCriadaPor}</strong><br>
                <span style="color: #aaa; margin-left: 20px;">Motivo: ${g.motivoOcorrencia} ${g.statusObs ? `(${g.statusObs})` : ''}</span>
            </div>
            ${g.anomaliaTratada ? `
            <div>
                <span style="color: #39FF14;">🟢 [${new Date(g.anomaliaTratadaEm).toLocaleString('pt-BR')}]</span> Tratativa por <strong>${g.anomaliaTratadaPor}</strong><br>
                <span style="color: #aaa; margin-left: 20px;">Decisão: ${g.planoAcao.decisaoAgenda}</span>
            </div>` : ''}
        </div>
    `;
    let htmlPendentes = pendentes.map(g => {
        const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
        const idsString = g.ids.join(',');
        const elementId = g.ids[0];
        return `
        <div class="card oc-card" data-data="${g.date}" data-comprador="${(g.details.comprador || '').toLowerCase()}" data-solicitante="${(g.details.solicitante || '').toLowerCase()}" data-autor="${(g.anomaliaCriadaPor || '').toLowerCase()}" data-status="PENDENTE" style="border-left: 4px solid #FF3131; padding: 15px; margin-bottom: 10px; transition: 0.2s;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='var(--bg-asfalto)'">
            <div class="oc-card-header" data-target="card-${elementId}" style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                <div>
                    <span style="background: var(--eletra-aqua); color: var(--bg-petroleo); padding: 2px 6px; border-radius: 3px; font-size: 0.65rem; font-weight: bold; margin-right: 8px;">${g.tipoFluxo || 'INBOUND'}</span>
                    <strong style="color: var(--eletra-aqua); font-size: 1.1rem;">${g.details.fornecedor || g.details.transp || 'Não Informado'}</strong>
                    <span style="font-size: 0.8rem; color: #888; margin-left: 10px;">Agendado: ${g.date.split('-').reverse().join('/')} - <strong style="color:white;">${timeWindow}</strong></span>
                    <br><span style="font-size: 0.75rem; color: #aaa; display: inline-block; margin-top: 4px;">PO: <strong style="color:white;">${g.details.poMat || '-'}</strong> | NF: <strong style="color:white;">${g.details.nf || '-'}</strong></span>
                    <span style="font-size: 0.75rem; color: #aaa; display: inline-block; margin-top: 4px; margin-left: 15px;">Sol: <strong style="color:#ddd;">${g.details.solicitante || '-'}</strong> | Comp: <strong style="color:#ddd;">${g.details.comprador || '-'}</strong></span><br>
                    <span style="color: #FF3131; font-weight: bold; font-size: 0.85rem; margin-top:5px; display:inline-block;"><i class="fa-solid fa-triangle-exclamation"></i> Pendente: ${g.motivoOcorrencia}</span>
                </div>
                <div><i class="fa-solid fa-chevron-down" style="color: #aaa;"></i></div>
            </div>
            <div id="card-${elementId}" style="display: none; margin-top: 15px; padding-top: 15px; border-top: 1px solid #333; cursor: default;">
                ${buildDiarioDeBordo(g)}
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px; font-size: 0.8rem; background: #0B0E11; padding: 10px; border-radius: 4px;">
                    <div>
                        <span style="color: #888;">PO Material:</span> <strong>${g.details.poMat || '-'}</strong><br>
                        <span style="color: #888;">NF Material:</span> <strong>${g.details.nf || '-'}</strong><br>
                        <span style="color: #888;">PO Frete:</span> <strong>${g.details.poFrete || '-'}</strong><br>
                        <span style="color: #888;">CTRC:</span> <strong>${g.details.ctrc || '-'}</strong>
                    </div>
                    <div>
                        <span style="color: #888;">Transp:</span> <strong>${g.details.transp || '-'}</strong><br>
                        <span style="color: #888;">Autor da Anomalia:</span> <strong>${g.anomaliaCriadaPor || '-'}</strong><br>
                        <span style="color: #888;">Comprador:</span> <strong>${g.details.comprador || '-'}</strong><br>
                        <span style="color: #888;">Solicitante:</span> <strong>${g.details.solicitante || '-'}</strong>
                    </div>
                </div>
                <div style="background: #1A1D21; padding: 15px; border-radius: 4px; border: 1px dashed #444;">
                    <h4 style="color: var(--eletra-aqua); margin-bottom: 10px; font-size: 0.85rem;"><i class="fa-solid fa-gavel"></i>Tratativa de anomalias</h4>
                    <div class="form-row-col" style="margin-bottom: 10px;">
                        <label style="color:var(--eletra-orange); margin-bottom:4px;">Decisão Estratégica:*</label>
                        <select id="acao-agenda-${elementId}" class="acao-agenda-select" data-target="tempos-${elementId}" style="width: 100%; padding: 8px; background: #0B0E11; color: white; border: 1px solid #444; border-radius: 4px; margin-bottom: 10px;">
                            <option value="">Selecione o destino desta carga...</option>
                            <option value="MANTER">MANTIDA (Anomalia sanada. A operação segue viva no Monitor)</option>
                            <option value="RESOLVER_MANUAL">RESOLVIDA E FINALIZADA (Inserir tempos passados manualmente abaixo)</option>
                            <option value="CANCELAR">CANCELADA (Rejeição/No-Show. Cortar e Liberar Slots futuros)</option>
                        </select>
                    </div>
                    <div id="tempos-${elementId}" style="display: none; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 10px; background: rgba(0, 212, 255, 0.05); padding: 10px; border-radius: 4px; border: 1px solid rgba(0, 212, 255, 0.2);">
                        <div class="form-row-col"><label style="font-size:0.7rem;">Chegada Real:</label><input type="time" id="t-chegada-${elementId}" style="width:100%; padding:5px; background:#000; color:white; border:1px solid #333;"></div>
                        <div class="form-row-col"><label style="font-size:0.7rem;">Descarga Real:</label><input type="time" id="t-descarga-${elementId}" style="width:100%; padding:5px; background:#000; color:white; border:1px solid #333;"></div>
                        <div class="form-row-col"><label style="font-size:0.7rem;">Saída Real:</label><input type="time" id="t-saida-${elementId}" style="width:100%; padding:5px; background:#000; color:white; border:1px solid #333;"></div>
                    </div>
                    <div class="form-row-col" style="margin-bottom: 10px;">
                        <textarea id="acao-${elementId}" rows="2" style="width: 100%; padding: 10px; background: #0B0E11; color: white; border: 1px solid #444; border-radius: 4px; resize: none;" placeholder="Descreva a justificativa para a auditoria..."></textarea>
                    </div>
                    <div style="display: flex; gap: 10px; justify-content: flex-end; align-items: center; flex-wrap: wrap;">
                        <button class="mark-btn action apply btn-confirm-tratativa" data-ids="${idsString}" data-element-id="${elementId}" style="font-size: 0.75rem;"><i class="fa-solid fa-check-double"></i> APLICAR DECISÃO</button>
                    </div>
                </div>
            </div>
        </div>
        `;
    }).join('');
    if (pendentes.length === 0) htmlPendentes = `<div style="text-align:center; padding:40px; color:#888; font-style:italic;"><i class="fa-solid fa-check-double" style="font-size:2rem; color:#39FF14; display:block; margin-bottom:10px;"></i>Nenhuma ocorrência pendente! Operação limpa.</div>`;
    let htmlTratadas = tratadas.map(g => {
        const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
        const elementId = g.ids[0];
        return `
        <div class="card oc-card" data-data="${g.date}" data-comprador="${(g.details.comprador || '').toLowerCase()}" data-solicitante="${(g.details.solicitante || '').toLowerCase()}" data-autor="${(g.anomaliaCriadaPor || '').toLowerCase()}" data-status="TRATADA" style="border-left: 4px solid #39FF14; padding: 15px; margin-bottom: 10px; transition: 0.2s;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='var(--bg-asfalto)'">
            <div class="oc-card-header" data-target="card-${elementId}" style="display: flex; justify-content: space-between; align-items: center; cursor: pointer;">
                <div>
                    <span style="background: var(--eletra-aqua); color: var(--bg-petroleo); padding: 2px 6px; border-radius: 3px; font-size: 0.65rem; font-weight: bold; margin-right: 8px;">${g.tipoFluxo || 'INBOUND'}</span>
                    <strong style="color: var(--eletra-aqua); font-size: 1.1rem;">${g.details.fornecedor || g.details.transp || 'Não Informado'}</strong>
                    <span style="font-size: 0.8rem; color: #888; margin-left: 10px;">Agendado: ${g.date.split('-').reverse().join('/')} - <strong style="color:white;">${timeWindow}</strong></span>
                    <br><span style="font-size: 0.75rem; color: #aaa; display: inline-block; margin-top: 4px;">PO: <strong style="color:white;">${g.details.poMat || '-'}</strong> | NF: <strong style="color:white;">${g.details.nf || '-'}</strong></span>
                    <span style="font-size: 0.75rem; color: #aaa; display: inline-block; margin-top: 4px; margin-left: 15px;">Sol: <strong style="color:#ddd;">${g.details.solicitante || '-'}</strong> | Comp: <strong style="color:#ddd;">${g.details.comprador || '-'}</strong></span><br>
                    <span style="color: #39FF14; font-weight: bold; font-size: 0.85rem; margin-top:5px; display:inline-block;"><i class="fa-solid fa-check"></i> Encerrado</span>
                </div>
                <div><i class="fa-solid fa-chevron-down" style="color: #aaa;"></i></div>
            </div>
            <div id="card-${elementId}" style="display: none; margin-top: 15px; padding-top: 15px; border-top: 1px solid #333; cursor: default;">
                ${buildDiarioDeBordo(g)}
                <div style="background: rgba(57, 255, 20, 0.05); padding: 10px; border-radius: 4px; border: 1px solid #39FF14; font-size: 0.85rem; color: #ddd;">
                    <strong style="color: #39FF14;">Plano de Ação Executado:</strong><br>
                    ${g.planoAcao.acao}
                </div>
            </div>
        </div>
        `;
    }).join('');
    if (tratadas.length === 0) htmlTratadas = `<div style="text-align:center; padding:20px; color:#888;">Nenhuma tratativa no histórico.</div>`;

    const template = document.getElementById('tpl-ocorrencias');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-ocorrencias não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);

    // Popula os filtros de múltipla seleção (Requer que o HTML tenha <select multiple>)
    const buildOptions = (arr) => arr.map(item => `<option value="${item.toLowerCase()}">${item}</option>`).join('');

    const selComprador = clone.getElementById('filtro-oc-comprador');
    if (selComprador && selComprador.tagName === 'SELECT') {
        selComprador.innerHTML = buildOptions(compradoresUnicos);
    }
    const selSolicitante = clone.getElementById('filtro-oc-solicitante');
    if (selSolicitante && selSolicitante.tagName === 'SELECT') {
        selSolicitante.innerHTML = buildOptions(solicitantesUnicos);
    }
    const selAutor = clone.getElementById('filtro-oc-autor');
    if (selAutor && selAutor.tagName === 'SELECT') {
        selAutor.innerHTML = buildOptions(autoresUnicos);
    }

    const countPendentes = clone.getElementById('oc-count-pendentes');
    if (countPendentes) countPendentes.textContent = pendentes.length;

    const countTratadas = clone.getElementById('oc-count-tratadas');
    if (countTratadas) countTratadas.textContent = tratadas.length;

    const divPendentes = clone.getElementById('oc-pendentes');
    if (divPendentes) divPendentes.innerHTML = htmlPendentes;

    const divTratadas = clone.getElementById('oc-tratadas');
    if (divTratadas) divTratadas.innerHTML = htmlTratadas;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function (e) {
        const tabBtn = e.target.closest('.tab-btn');
        if (tabBtn) {
            const targetId = tabBtn.getAttribute('data-target');
            if (targetId) {
                const propsContainer = tabBtn.closest('.props-container');
                propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                const target = document.getElementById(targetId);
                if (target) target.classList.add('active');
                tabBtn.classList.add('active');
            }
            return;
        }

        if (e.target.closest('#btn-filtrar-oc')) {
            window.filtrarOcorrenciasTela();
            return;
        }

        if (e.target.closest('#btn-limpar-oc')) {
            window.limparFiltrosOcorrencias();
            return;
        }

        const ocCardHeader = e.target.closest('.oc-card-header');
        if (ocCardHeader) {
            const targetId = ocCardHeader.getAttribute('data-target');
            window.toggleAnomaly(targetId);
            return;
        }

        const btnConfirmTratativa = e.target.closest('.btn-confirm-tratativa');
        if (btnConfirmTratativa) {
            window.confirmTratativa(btnConfirmTratativa.getAttribute('data-ids'), btnConfirmTratativa.getAttribute('data-element-id'));
            return;
        }
    });

    wrapper.addEventListener('change', function (e) {
        if (e.target.classList.contains('acao-agenda-select')) {
            const targetId = e.target.getAttribute('data-target');
            const targetDiv = document.getElementById(targetId);
            if (targetDiv) {
                targetDiv.style.display = e.target.value === 'RESOLVER_MANUAL' ? 'grid' : 'none';
            }
        }
    });

    container.appendChild(wrapper);
}

/* =========================================
   MÓDULO: DIÁRIO DE BORDO (AUDITORIA DE OCORRÊNCIAS)
   ========================================= */
async function renderDiarioDeBordo(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Diário de Bordo...</div>';
    const filterDate = window.currentDiarioDate || SYSTEM_DATE_STR;
    window.currentDiarioDate = filterDate;
    const allAppts = await StorageManager.getAppointments();
    const dailyAppts = allAppts.filter(a => a.date === filterDate && (a.tipoFluxo === 'INBOUND' || !a.tipoFluxo));
    const grouped = {};
    dailyAppts.forEach(a => {
        const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`;
        if (!grouped[key]) {
            grouped[key] = {
                date: a.date, timeStart: a.time, timeEnd: a.time,
                details: a.details, status: a.status,
                userName: a.userName, timestamp: a.timestamp || new Date().toISOString(), // Adicionado horaEntrada
                horaChegada: a.horaChegada, horaDescarga: a.horaDescarga, horaSaida: a.horaSaida,
                motivoOcorrencia: a.motivoOcorrencia, statusObs: a.statusObs,
                anomaliaCriadaPor: a.anomaliaCriadaPor, anomaliaCriadaEm: a.anomaliaCriadaEm,
                anomaliaTratadaPor: a.anomaliaTratadaPor, anomaliaTratadaEm: a.anomaliaTratadaEm,
                planoAcao: a.planoAcao, statusUpdatedAt: a.statusUpdatedAt, statusUpdatedBy: a.statusUpdatedBy
            };
        }
        if (a.time < grouped[key].timeStart) grouped[key].timeStart = a.time;
        if (a.time > grouped[key].timeEnd) grouped[key].timeEnd = a.time;
        if (['FINALIZADO', 'CANCELADO', 'ANOMALIA', 'RESOLVIDO'].includes(a.status)) {
            grouped[key].status = a.status;
        }
        if (a.horaChegada) grouped[key].horaChegada = a.horaChegada;
        if (a.horaEntrada) grouped[key].horaEntrada = a.horaEntrada;
        if (a.horaDescarga) grouped[key].horaDescarga = a.horaDescarga;
        if (a.horaSaida) grouped[key].horaSaida = a.horaSaida;
        if (a.anomaliaCriadaEm) { grouped[key].anomaliaCriadaEm = a.anomaliaCriadaEm; grouped[key].anomaliaCriadaPor = a.anomaliaCriadaPor; grouped[key].motivoOcorrencia = a.motivoOcorrencia; grouped[key].statusObs = a.statusObs; }
        if (a.anomaliaTratadaEm) { grouped[key].anomaliaTratadaEm = a.anomaliaTratadaEm; grouped[key].anomaliaTratadaPor = a.anomaliaTratadaPor; grouped[key].planoAcao = a.planoAcao; }
    });
    const calcRealEnd = (timeStr) => {
        let [h, m] = timeStr.split(':').map(Number);
        m += 10; if (m >= 60) { h++; m -= 60; }
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };
    const groupedArray = Object.values(grouped).sort((a, b) => a.timeStart.localeCompare(b.timeStart));
    let cardsHtml = groupedArray.map((g, index) => {
        const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
        const elementId = `db-card-${index}`;
        let statusColor = '#aaa';
        if (g.status === 'AGENDADO') statusColor = 'var(--eletra-aqua)';
        else if (g.status === 'CHEGOU' || g.status === 'EM DESCARGA') statusColor = 'var(--eletra-orange)';
        else if (g.status === 'FINALIZADO' || g.status === 'RESOLVIDO') statusColor = '#39FF14';
        else if (g.status === 'CANCELADO' || g.status === 'ANOMALIA' || g.status === 'ATRASADO') statusColor = '#FF3131';
        let timeline = [];
        if (g.timestamp) timeline.push({ time: g.timestamp, text: `Agendamento criado por <strong>${g.userName}</strong>`, icon: 'fa-calendar-check', color: '#00D4FF' });
        if (g.horaChegada) timeline.push({ time: g.horaChegada, text: `Chegada registrada (Portaria)`, icon: 'fa-truck-arrow-right', color: 'var(--eletra-orange)' });
        if (g.horaEntrada) timeline.push({ time: g.horaEntrada, text: `Entrada registrada (Portaria)`, icon: 'fa-door-open', color: 'var(--eletra-aqua)' });
        if (g.horaDescarga) timeline.push({ time: g.horaDescarga, text: `Início de Descarga (Doca)`, icon: 'fa-dolly', color: 'var(--eletra-orange)' });
        if (g.horaSaida) timeline.push({ time: g.horaSaida, text: `Saída registrada / Operação Finalizada`, icon: 'fa-check-double', color: '#39FF14' });
        if (g.anomaliaCriadaEm) timeline.push({ time: g.anomaliaCriadaEm, text: `Anomalia apontada por <strong>${g.anomaliaCriadaPor}</strong><br><span style="color:#aaa;">Motivo: ${g.motivoOcorrencia} ${g.statusObs ? '(' + g.statusObs + ')' : ''}</span>`, icon: 'fa-triangle-exclamation', color: '#FF3131' });
        if (g.anomaliaTratadaEm) timeline.push({ time: g.anomaliaTratadaEm, text: `Tratativa por <strong>${g.anomaliaTratadaPor}</strong><br><span style="color:#aaa;">Decisão: ${g.planoAcao.decisaoAgenda} <br> Ação: ${g.planoAcao.acao}</span>`, icon: 'fa-gavel', color: '#39FF14' });
        timeline.sort((a, b) => new Date(a.time) - new Date(b.time));
        let timelineHtml = timeline.map(t => `
            <div style="position: relative; padding-left: 20px; margin-bottom: 15px;">
                <div style="position: absolute; left: -6px; top: 2px; width: 10px; height: 10px; border-radius: 50%; background: ${t.color}; box-shadow: 0 0 5px ${t.color};"></div>
                <div style="font-size: 0.7rem; color: #888; margin-bottom: 2px;">${new Date(t.time).toLocaleString('pt-BR')}</div>
                <div style="font-size: 0.8rem; color: #ddd;"><i class="fa-solid ${t.icon}" style="color:${t.color}; margin-right:5px;"></i> ${t.text}</div>
            </div>
        `).join('');
        return `
        <div class="card" style="border-left: 4px solid ${statusColor}; padding: 15px; margin-bottom: 10px; transition: 0.2s;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='var(--bg-asfalto)'">
            <div class="db-card-header" data-target="${elementId}" style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; cursor: pointer;">
                <div style="flex: 1; min-width: 300px;">
                    <strong style="color:var(--eletra-aqua); font-size:1.1rem;">${timeWindow}</strong>
                    <span style="color:#888; font-size:0.8rem; margin-left:10px;">Sol: <strong style="color:#ddd;">${g.details.solicitante || '-'}</strong> | Comp: <strong style="color:#ddd;">${g.details.comprador || '-'}</strong></span>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; font-size: 0.8rem; color: #aaa;">
                        <div>
                            <span style="color:#777;">PO Material:</span> <strong style="color:#ddd;">${g.details.poMat}</strong><br>
                            <span style="color:#777;">NF Material:</span> <strong style="color:#ddd;">${g.details.nf}</strong><br>
                            <span style="color:#777;">Fornecedor:</span> <strong style="color:#ddd;">${g.details.fornecedor || '-'}</strong> <span style="font-size:0.7rem;">(${g.details.cnpjFornecedor || '-'})</span>
                        </div>
                        <div>
                            <span style="color:#777;">PO Frete:</span> <strong style="color:#ddd;">${g.details.poFrete || '-'}</strong><br>
                            <span style="color:#777;">CTRC:</span> <strong style="color:#ddd;">${g.details.ctrc || '-'}</strong><br>
                            <span style="color:#777;">Transp:</span> <strong style="color:#ddd;">${g.details.transp || '-'}</strong> <span style="font-size:0.7rem;">(${g.details.cnpjTransp || '-'})</span>
                        </div>
                    </div>
                    <div style="margin-top: 8px; font-size: 0.8rem;">
                        <span style="color:#777;">Obs:</span> <span style="color:#ddd; font-style:italic;">${g.details.obs || 'Nenhuma'}</span>
                    </div>
                </div>
                <div style="text-align: right; min-width: 150px;">
                    <span style="border: 1px solid ${statusColor}; color: ${statusColor}; padding: 4px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: bold; display:inline-block; margin-bottom:5px;">
                        ${g.status}
                    </span>
                    ${g.planoAcao ? `<br><span style="font-size:0.7rem; color:#888;">Tratativa: <strong style="color:#39FF14;">${g.planoAcao.decisaoAgenda}</strong></span>` : ''}
                    <div style="margin-top: 15px; color: #888; font-size: 0.75rem;"><i class="fa-solid fa-chevron-down"></i> Histórico Completo</div>
                </div>
            </div>
            <div id="${elementId}" style="display: none; margin-top: 15px; padding-top: 15px; border-top: 1px dashed #444; cursor: default;">
                <h5 style="color: #aaa; margin-bottom: 15px; text-transform: uppercase;"><i class="fa-solid fa-clock-rotate-left"></i> Histórico de Eventos Logísticos</h5>
                <div style="border-left: 2px solid #333; margin-left: 5px;">
                    ${timelineHtml}
                </div>
            </div>
        </div>
        `;
    }).join('');
    if (groupedArray.length === 0) cardsHtml = `<div style="text-align:center; padding:40px; color:#888; font-style:italic;">Nenhum agendamento encontrado para esta data.</div>`;

    const template = document.getElementById('tpl-diario-bordo');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-diario-bordo não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);

    const inputDate = clone.getElementById('diario-date');
    if (inputDate) inputDate.value = filterDate;

    const countBadge = clone.getElementById('db-inbound-count');
    if (countBadge) countBadge.textContent = groupedArray.length;

    const divCards = clone.getElementById('db-inbound-cards');
    if (divCards) divCards.innerHTML = cardsHtml;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function (e) {
        const tabBtn = e.target.closest('.tab-btn');
        if (tabBtn) {
            const targetId = tabBtn.getAttribute('data-target');
            if (targetId) {
                const propsContainer = tabBtn.closest('.props-container');
                propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                const target = document.getElementById(targetId);
                if (target) target.classList.add('active');
                tabBtn.classList.add('active');
            }
            return;
        }

        const dbCardHeader = e.target.closest('.db-card-header');
        if (dbCardHeader) {
            const targetId = dbCardHeader.getAttribute('data-target');
            const el = document.getElementById(targetId);
            if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
            return;
        }
    });

    wrapper.addEventListener('change', function (e) {
        if (e.target.id === 'diario-date') {
            window.currentDiarioDate = e.target.value;
            window.renderDiarioDeBordo(document.getElementById('workspace'));
        }
    });

    container.appendChild(wrapper);
}

/* =========================================
   MÓDULO: GESTÃO DE CANHOTOS (TORRE VISUAL)
   ========================================= */
async function renderGestaoCanhotos(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Torre de Controle de Canhotos...</div>';

    try {
        const viagens = await StorageManager.getViagens();

        let canhotos = [];
        viagens.forEach(v => {
            if (v.paradas && Array.isArray(v.paradas)) {
                v.paradas.forEach((p, idx) => {
                    if (p.comprovanteUrl || p.comprovanteRejeitadoUrl) {
                        canhotos.push({
                            oe: v.oe || v.id_doc,
                            viagemId: v.id_doc,
                            transportadora: v.transportadora,
                            destinoIdx: idx,
                            cliente: p.clienteNome || 'Cliente',
                            nfs: p.nfsEvidenciadas ? p.nfsEvidenciadas.join(', ') : 'N/A',
                            status: p.status,
                            url: p.comprovanteUrl || p.comprovanteRejeitadoUrl,
                            dataConclusao: p.dataConclusao,
                            motivoRejeicao: p.motivoRejeicaoPod
                        });
                    }
                });
            }
        });

        canhotos.sort((a, b) => {
            let dA = a.dataConclusao ? new Date(a.dataConclusao) : new Date(0);
            let dB = b.dataConclusao ? new Date(b.dataConclusao) : new Date(0);
            return dB - dA;
        });

        const template = document.getElementById('tpl-gestao-canhotos');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-gestao-canhotos não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);

        const grid = clone.getElementById('grid-canhotos');
        if (grid) {
            if (canhotos.length === 0) {
                grid.innerHTML = '<div style="color:#888; grid-column: 1 / -1; text-align:center; padding: 20px;">Nenhum canhoto anexado até o momento.</div>';
            } else {
                grid.innerHTML = canhotos.map(c => {
                    let badge = '';
                    if (c.status === 'CANHOTO REJEITADO') badge = '<span style="background:#FF3131; color:white; padding:2px 6px; border-radius:4px; font-size:0.7rem; font-weight:bold;">REJEITADO</span>';
                    else if (c.status === 'CONCLUÍDO') badge = '<span style="background:#39FF14; color:black; padding:2px 6px; border-radius:4px; font-size:0.7rem; font-weight:bold;">AGUARDANDO AUDITORIA</span>';
                    else badge = `<span style="background:#555; color:white; padding:2px 6px; border-radius:4px; font-size:0.7rem;">${c.status}</span>`;

                    return `
                    <div style="background:#1A1D21; border:1px solid #333; border-radius:8px; overflow:hidden; display:flex; flex-direction:column;">
                        <div style="height:150px; background:#0B0E11; display:flex; justify-content:center; align-items:center; border-bottom:1px solid #333; cursor:pointer;" onclick="window.open('${c.url}', '_blank')">
                            ${c.url.toLowerCase().includes('.pdf') ? '<i class="fa-solid fa-file-pdf" style="font-size:3rem; color:#FF3131;"></i>' : `<img src="${c.url}" style="width:100%; height:100%; object-fit:cover;">`}
                        </div>
                        <div style="padding:15px; flex:1; display:flex; flex-direction:column;">
                            <div style="display:flex; justify-content:space-between; margin-bottom:10px;"><strong style="color:var(--eletra-aqua); font-size:0.9rem;">OE: ${c.oe}</strong>${badge}</div>
                            <div style="font-size:0.75rem; color:#aaa; margin-bottom:5px;"><strong>Transp:</strong> ${c.transportadora}</div>
                            <div style="font-size:0.75rem; color:#aaa; margin-bottom:5px;"><strong>Cliente:</strong> ${c.cliente}</div>
                            <div style="font-size:0.75rem; color:#aaa; margin-bottom:10px;"><strong>NFs:</strong> ${c.nfs}</div>
                            ${c.motivoRejeicao ? `<div style="font-size:0.7rem; color:#FF3131; background:rgba(255,49,49,0.1); padding:5px; border-radius:4px; margin-bottom:10px;">Motivo: ${c.motivoRejeicao}</div>` : ''}
                            <div style="margin-top:auto; text-align:right;"><a href="${c.url}" target="_blank" class="mark-btn" style="text-decoration:none; display:inline-block; font-size:0.7rem; border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px;">VISUALIZAR EVIDÊNCIA</a></div>
                        </div>
                    </div>
                    `;
                }).join('');
            }
        }
        container.appendChild(clone);
    } catch (e) {
        console.error("Erro ao carregar canhotos:", e);
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar a torre de controle de canhotos.</div>';
    }
}

window.toggleAnomaly = function (id) {
    const card = document.getElementById(id);
    if (card) { card.style.display = card.style.display === 'none' ? 'block' : 'none'; }
}

window.confirmTratativa = async function (idsString, elementId) {
    const acaoAgenda = document.getElementById(`acao-agenda-${elementId}`).value;
    const acao = document.getElementById(`acao-${elementId}`).value.trim();
    if (!acaoAgenda) { notify("Selecione a Decisão Estratégica da Agenda.", "error"); return; }
    if (!acao) { notify("Descreva a justificativa da auditoria.", "error"); return; }
    const temposManuais = {
        chegada: document.getElementById(`t-chegada-${elementId}`) ? document.getElementById(`t-chegada-${elementId}`).value : null,
        descarga: document.getElementById(`t-descarga-${elementId}`) ? document.getElementById(`t-descarga-${elementId}`).value : null,
        saida: document.getElementById(`t-saida-${elementId}`) ? document.getElementById(`t-saida-${elementId}`).value : null
    };
    if (acaoAgenda === 'RESOLVER_MANUAL' && (!temposManuais.chegada || !temposManuais.saida)) {
        if (!confirm("Tempos em branco! Isso prejudicará o Relatório de Lead Time. Deseja prosseguir mesmo assim?")) return;
    }
    if (!confirm(`Confirma a tratativa definitiva com a decisão: ${acaoAgenda}?`)) return;
    const plano = { acao: acao, decisaoAgenda: acaoAgenda, responsavel: CURRENT_USER.name, timestamp: new Date().toISOString() };
    const res = await StorageManager.saveTratativa(idsString, plano, acaoAgenda, temposManuais);
    if (res.success) {
        notify("Ocorrência encerrada com sucesso!", "success");
        renderOcorrencias(document.getElementById('workspace'));
    } else { notify(res.msg, "error"); }
}

window.copyToClipboardHtml = function (po, nf, forn, motivo, obs, comp, sol, dataAg, dataAnom, userAnom, fluxo) {
    const html = `
        <div style="font-family: Arial, sans-serif; color: #333;">
            <h3 style="color: #FF3131; border-bottom: 2px solid #FF3131; padding-bottom: 5px; margin-top: 0;">🚨 Alerta de Ocorrência Logística - ${fluxo || 'INBOUND'}</h3>
            <table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width: 100%; max-width: 600px; border-color: #ccc;">
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; width: 35%; color: #555;">Fornecedor</th>
                    <td style="font-weight: bold; color: #000;">${forn || 'Não informado no Agendamento'}</td>
                </tr>
                <tr>
                    <th style="text-align: left; color: #555;">Nota Fiscal / PO</th>
                    <td><strong>NF:</strong> ${nf} &nbsp;|&nbsp; <strong>PO:</strong> ${po}</td>
                </tr>
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; color: #555;">Janela Agendada</th>
                    <td style="font-weight: bold;">${dataAg}</td>
                </tr>
                <tr>
                    <th style="text-align: left; color: #FF3131;">Causa Raiz da Falha</th>
                    <td style="font-weight: bold; color: #FF3131;">${motivo}</td>
                </tr>
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; color: #555;">Observação (Portaria)</th>
                    <td>${obs || 'Sem observações adicionais.'}</td>
                </tr>
                <tr>
                    <th style="text-align: left; color: #555;">Registro da Anomalia</th>
                    <td style="font-size: 0.9em;">
                        <strong>Apontado em:</strong> ${dataAnom}<br>
                        <strong>Apontado por:</strong> ${userAnom}
                    </td>
                </tr>
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; color: #555;">Equipe Interna</th>
                    <td><strong>Comprador:</strong> ${comp} &nbsp;|&nbsp; <strong>Solicitante:</strong> ${sol || '-'}</td>
                </tr>
            </table>
            <br>
            <p style="margin: 5px 0;">Prezados,</p>
            <p style="margin: 5px 0;">Por favor, verifiquem o ocorrido acima e nos retornem com o plano de ação o mais breve possível para não impactarmos a operação.</p>
        </div>
    `;
    const tempElement = document.createElement("div");
    tempElement.innerHTML = html;
    document.body.appendChild(tempElement);
    const range = document.createRange();
    range.selectNode(tempElement);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    try {
        document.execCommand("copy");
        notify("Tabela corporativa copiada! Cole no corpo do seu e-mail.", "info");
    } catch (err) {
        notify("Erro ao copiar para a área de transferência.", "error");
    }
    window.getSelection().removeAllRanges();
    document.body.removeChild(tempElement);
}

window.filtrarOcorrenciasTela = function () {
    // Helper para pegar valores de um select múltiplo
    const getSelectedValues = (elementId) => {
        const select = document.getElementById(elementId);
        if (!select) return [];
        return Array.from(select.selectedOptions).map(option => option.value.toLowerCase());
    };

    const dData = document.getElementById('filtro-oc-data').value;
    const dCompArr = getSelectedValues('filtro-oc-comprador');
    const dSolArr = getSelectedValues('filtro-oc-solicitante');
    const dAutArr = getSelectedValues('filtro-oc-autor');
    const dStat = document.getElementById('filtro-oc-status').value;

    document.querySelectorAll('.oc-card').forEach(card => {
        let mostrar = true;
        const cardComprador = card.getAttribute('data-comprador');
        const cardSolicitante = card.getAttribute('data-solicitante');
        const cardAutor = card.getAttribute('data-autor');

        if (dData && card.getAttribute('data-data') !== dData) mostrar = false;
        if (dStat && card.getAttribute('data-status') !== dStat) mostrar = false;

        if (dCompArr.length > 0 && !dCompArr.includes(cardComprador)) mostrar = false;
        if (dSolArr.length > 0 && !dSolArr.includes(cardSolicitante)) mostrar = false;
        if (dAutArr.length > 0 && !dAutArr.includes(cardAutor)) mostrar = false;

        card.style.display = mostrar ? 'block' : 'none';
    });
}

window.limparFiltrosOcorrencias = function () {
    ['filtro-oc-data', 'filtro-oc-comprador', 'filtro-oc-solicitante', 'filtro-oc-autor', 'filtro-oc-status'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    document.querySelectorAll('.oc-card').forEach(card => card.style.display = 'block');
}

window.atualizarMestreOutbound = async function (id_doc, status) {
    if (!confirm(`Confirma apontar a Doca como: ${status}?`)) return;
    await StorageManager.updateViagemStatus(id_doc, status);
    notify(`Status do cabeçalho atualizado para ${status}!`, "success");
    renderMonitor(document.getElementById('workspace'));
}

window.anomaliaMestreOutbound = async function (id_doc) {
    const motivo = prompt("Descreva o motivo da Anomalia na Doca:");
    if (!motivo) return;
    await StorageManager.updateViagemStatus(id_doc, 'ANOMALIA');
    StorageManager.logAction("MONITOR", `Anomalia OE na Doca. Motivo: ${motivo}`);
    notify(`Anomalia registrada e operação travada!`, "error");
    renderMonitor(document.getElementById('workspace'));
}

window.largadaOutbound = async function (id_doc) {
    if (!confirm(`Confirmar o INÍCIO (Largada)?\nIsso trancará o escopo da OE permanentemente e destravará os destinos para a Torre de Controle.`)) return;
    await StorageManager.updateViagemStatus(id_doc, 'EM TRÂNSITO');
    StorageManager.logAction("MONITOR", `Largada ativada (EM TRÂNSITO). Escopo Fechado.`);
    notify(`Veículo faturado e liberado para a rua. Destinos ativados!`, "success");
    renderMonitor(document.getElementById('workspace'));
}

window.atualizarParadaOutbound = async function (id_viagem, indexParada, status) {
    if (!confirm(`Confirma o evento ${status} para este destino?`)) return;

    const dbRef = db.collection('viagens').doc(id_viagem);
    const docSnap = await dbRef.get();
    if (!docSnap.exists) return;

    let viagem = docSnap.data();
    if (!viagem.paradas || !viagem.paradas[indexParada]) return;

    viagem.paradas[indexParada].status = status;

    await dbRef.update({ paradas: viagem.paradas });
    StorageManager.logAction("TORRE", `Destino ${indexParada + 1} em rota alterado para ${status}`);
    notify(`Apontamento da rota atualizado!`, "success");
    renderMonitor(document.getElementById('workspace'));
}

window.anomaliaParadaOutbound = async function (id_viagem, indexParada) {
    const motivo = prompt("Descreva a anomalia ocorrida neste cliente:");
    if (!motivo) return;
    await window.atualizarParadaOutbound(id_viagem, indexParada, 'ANOMALIA');
    StorageManager.logAction("TORRE", `Anomalia em Rota. Motivo: ${motivo}`);
}

window.finalizarViagemOutbound = async function (id_doc) {
    if (!confirm(`Confirmar O FIM DE CICLO DA OPERAÇÃO?\nTodas as entregas constam como baixadas com sucesso ou tratadas.`)) return;
    await StorageManager.updateViagemStatus(id_doc, 'FIM DE VIAGEM');
    StorageManager.logAction("MONITOR", `Ciclo da Viagem finalizado globalmente.`);
    notify(`Viagem Encerrada com Sucesso!`, "success");
    renderMonitor(document.getElementById('workspace'));
}

// ÉPICO 5: UPLOAD DE EVIDÊNCIAS (POD) NO FIREBASE STORAGE
window.abrirModalUploadPod = async function (id_viagem, indexParada) {
    try {
        const docSnap = await db.collection('viagens').doc(id_viagem).get();
        const parada = docSnap.data().paradas[indexParada];

        // Puxa as NFs separadas por vírgula e cria um array limpo
        const nfsStr = parada.notaFiscal || parada.notasFiscais || '';
        const nfs = nfsStr.split(/[,/;-]+/).map(n => n.trim()).filter(n => n);

        // Gera os Checkboxes
        let htmlCheckboxes = nfs.map(nf => `
            <label style="display:flex; align-items:center; gap:8px; margin-bottom:8px; cursor:pointer;">
                <input type="checkbox" class="chk-up-nf" value="${nf}" checked style="transform:scale(1.2);">
                <span style="color:white; font-size:0.85rem;">Nota Fiscal: ${nf}</span>
            </label>
        `).join('');

        if (nfs.length === 0) htmlCheckboxes = `<div style="color:#888; font-size:0.8rem;">Nenhuma NF associada. Apenas anexe o documento do local.</div>`;

        document.getElementById('up-pod-viagem').value = id_viagem;
        document.getElementById('up-pod-index').value = indexParada;
        document.getElementById('up-pod-nfs').innerHTML = htmlCheckboxes;
        document.getElementById('up-pod-file').value = '';

        document.getElementById('modal-backdrop').style.display = 'block';
        document.getElementById('modal-upload-pod').style.display = 'block';
    } catch (e) {
        notify("Erro ao carregar NFs do destino.", "error");
    }
}

window.confirmarUploadPod = async function () {
    const id_viagem = document.getElementById('up-pod-viagem').value;
    const indexParada = parseInt(document.getElementById('up-pod-index').value);
    const inputElement = document.getElementById('up-pod-file');

    if (!inputElement.files || inputElement.files.length === 0) {
        notify("Selecione um arquivo ou tire uma foto do canhoto.", "error");
        return;
    }

    // Coleta as NFs que o motorista marcou no Checkbox
    const chks = document.querySelectorAll('.chk-up-nf');
    let nfsEvidenciadas = [];
    chks.forEach(chk => { if (chk.checked) nfsEvidenciadas.push(chk.value); });

    const arquivo = inputElement.files[0];
    const btn = document.getElementById('btn-confirm-upload');
    const txtOrig = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ENVIANDO...';
    btn.disabled = true;

    try {
        const storageRef = firebase.storage().ref(`canhotos_pod/${id_viagem}_stop_${indexParada}_${Date.now()}_${arquivo.name}`);
        const uploadTask = await storageRef.put(arquivo);
        const downloadUrl = await uploadTask.ref.getDownloadURL();

        const dbRef = db.collection('viagens').doc(id_viagem);
        const docSnap = await dbRef.get();
        let viagem = docSnap.data();

        // Atualiza a parada específica com a foto e o Array de NFs que o motorista indicou
        viagem.paradas[indexParada].status = 'CONCLUÍDO';
        viagem.paradas[indexParada].comprovanteUrl = downloadUrl;
        viagem.paradas[indexParada].nfsEvidenciadas = nfsEvidenciadas;
        viagem.paradas[indexParada].dataConclusao = new Date().toISOString();

        let todasParadasConcluidas = viagem.paradas.every(p => p.status === 'CONCLUÍDO' || p.status === 'ANOMALIA');
        let novoStatusViagemGlobal = viagem.statusTracking;
        if (todasParadasConcluidas) novoStatusViagemGlobal = 'AGUARDANDO VALIDAÇÃO POD';

        let agoraISO = new Date().toISOString();

        await dbRef.update({
            paradas: viagem.paradas,
            statusTracking: novoStatusViagemGlobal,
            dataUltimoStatus: agoraISO,
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: agoraISO,
                usuario: window.CURRENT_USER?.name || 'Usuário Desconhecido',
                evento: `POD anexado no Destino ${indexParada + 1} (NFs Evidenciadas: ${nfsEvidenciadas.length > 0 ? nfsEvidenciadas.join(', ') : 'Nenhuma/Genérico'}).`
            })
        });

        notify("POD anexado e destino concluído!", "success");
        document.getElementById('modal-upload-pod').style.display = 'none';
        document.getElementById('modal-backdrop').style.display = 'none';
        window.renderMonitor(document.getElementById('workspace'), true);

    } catch (e) {
        notify("Erro de rede no upload do Firebase Storage.", "error");
    } finally {
        btn.innerHTML = txtOrig;
        btn.disabled = false;
    }
}

window.confirmarAprovacaoEletra = async function () {
    if (!confirm("Salvar a aprovação das NFs selecionadas?\n(As NFs desmarcadas não farão parte da medição para pagamento).")) return;

    const id_viagem = document.getElementById('ap-pod-viagem').value;
    const btn = document.getElementById('btn-confirm-aprovacao');
    const txtOrig = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> SALVANDO...';
    btn.disabled = true;

    try {
        const dbRef = db.collection('viagens').doc(id_viagem);
        const docSnap = await dbRef.get();
        if (!docSnap.exists) {
            notify("Viagem não encontrada.", "error");
            return;
        }
        let viagem = docSnap.data() || {};
        let paradas = Array.isArray(viagem.paradas) ? viagem.paradas : [];

        // Varre as paradas e coleta as NFs que o usuário Eletra DEIXOU marcadas
        paradas.forEach((p, idx) => {
            if (p.status === 'CONCLUÍDO') {
                const chks = document.querySelectorAll(`.chk-aprov-nf-${idx}`);
                let aprovadas = [];
                chks.forEach(chk => { if (chk.checked) aprovadas.push(chk.value); });
                p.nfsAprovadasPelaEletra = aprovadas;
            }
        });

        let agoraISO = new Date().toISOString();

        await dbRef.update({
            paradas: paradas,
            statusTracking: 'POD APROVADO',
            dataUltimoStatus: agoraISO,
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: agoraISO,
                usuario: window.CURRENT_USER?.name || 'Usuário Desconhecido',
                evento: `Auditoria Eletra: Documentação validada por NF e APROVADA globalmente.`
            })
        });

        notify("Comprovantes auditados! Viagem liberada para encerramento do Transportador.", "success");
        document.getElementById('modal-aprovar-pod').style.display = 'none';
        document.getElementById('modal-backdrop').style.display = 'none';

        // Avisa a transportadora!
        if (typeof window.dispatchSmartNotification === 'function') {
            const transpCnpj = viagem.transportadoraCNPJ;
            if (transpCnpj) window.dispatchSmartNotification(`Os comprovantes da OE ${viagem.oe || id_viagem} foram APROVADOS pela Eletra. Finalize a viagem.`, 'GERAL', 'POD_APROVADO');
        }

        window.renderMonitor(document.getElementById('workspace'), true);
    } catch (e) {
        notify("Erro ao gravar auditoria.", "error");
    } finally {
        btn.innerHTML = txtOrig;
        btn.disabled = false;
    }
}

window.aprovarPodsEletra = async function (id_viagem) {
    if (!confirm("Confirma que todos os canhotos anexados estão corretos, assinados e legíveis?\n\nEsta ação liberará a transportadora para encerrar formalmente a viagem.")) return;

    try {
        const dbRef = db.collection('viagens').doc(id_viagem);
        const docSnap = await dbRef.get();
        const viagemData = docSnap.exists ? (docSnap.data() || {}) : {};
        let agoraISO = new Date().toISOString();

        await dbRef.update({
            statusTracking: 'POD APROVADO',
            dataUltimoStatus: agoraISO,
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: agoraISO,
                usuario: window.CURRENT_USER?.name || 'Usuário Desconhecido',
                evento: `Auditoria Eletra: Todos os comprovantes físicos (PODs) desta viagem foram verificados e APROVADOS.`
            })
        });

        if (typeof notify === 'function') notify("Comprovantes aprovados! A transportadora já pode encerrar a viagem.", "success");

        // Dispara notificação para a transportadora saber que foi aprovado
        if (typeof window.dispatchSmartNotification === 'function') {
            const transpCnpj = viagemData.transportadoraCNPJ;
            if (transpCnpj) window.dispatchSmartNotification(`Os comprovantes da OE ${viagemData.oe || id_viagem} foram APROVADOS pela Eletra. Por favor, encerre a viagem no portal.`, 'GERAL', 'POD_APROVADO');
        }

        window.renderMonitor(document.getElementById('workspace'));
    } catch (e) {
        console.error("Erro na auditoria de PODs:", e);
        if (typeof notify === 'function') notify("Falha ao registrar aprovação no banco de dados.", "error");
    }
}