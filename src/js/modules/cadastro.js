export const name = 'CADASTRO';
export function init() {
    console.log('Módulo CADASTRO inicializado');
    window.renderEquipamento = renderEquipamento;
    window.handleSaveEquipamento = handleSaveEquipamento;
    window.handleEditEquipamento = handleEditEquipamento;
    window.handleDeleteEquipamento = handleDeleteEquipamento;
    window.calcCapacidade = calcCapacidade;
    window.checkReboqueRequirement = checkReboqueRequirement;
    window.suggestTara = suggestTara;
    window.validateTranspDates = validateTranspDates;
    window.renderCliente = renderCliente;
    window.buscaCepCliente = buscaCepCliente;
    window.handleSaveCliente = handleSaveCliente;
    window.handleEditCliente = handleEditCliente;
    window.handleDeleteCliente = handleDeleteCliente;
    window.renderProduto = renderProduto;
    window.renderFornecedor = renderFornecedor;
    window.autoFillCodigoLoja = autoFillCodigoLoja;
    window.buscaCepFornecedor = buscaCepFornecedor;
    window.handleSaveFornecedor = handleSaveFornecedor;
    window.handleEditFornecedor = handleEditFornecedor;
    window.handleDeleteFornecedor = handleDeleteFornecedor;
    window.renderTransportadora = renderTransportadora;
    window.handleSaveTransportadora = handleSaveTransportadora;
    window.handleEditTransportadora = handleEditTransportadora;
    window.cancelEditMode = cancelEditMode;
    window.adicionarLinhaContatoTransp = adicionarLinhaContatoTransp;
    window.handleDeleteTransportadora = handleDeleteTransportadora;
    window.renderMotorista = renderMotorista;
    window.handleSaveMotorista = handleSaveMotorista;
    window.handleEditMotorista = handleEditMotorista;
    window.handleDeleteMotorista = handleDeleteMotorista;
    window.renderItinerarios = renderItinerarios;
    window.buscaCepItinerarioMap = buscaCepItinerarioMap;
    window.renderTabelasFrete = renderTabelasFrete;
    window.salvarTabelaFrete = salvarTabelaFrete;
}

function checkCadastroAccess() {
    if (!window.CURRENT_USER) return false;
    const level = window.ROLE_PERMISSIONS[window.CURRENT_USER.role].level;
    if (level >= 3) return true; // MASTER e GESTOR possuem acesso irrestrito.
    if (level === 2 && window.CURRENT_USER.areas && window.CURRENT_USER.areas.includes('Fretes')) return true; // USER apenas se for da área de Fretes.
    return false;
}

/* --- MÓDULO TRANSPORTADORA (COMPLETO) --- */
async function renderTransportadora(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`;
        return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando banco de transportadoras...</div>';
    const transps = await StorageManager.getTransportadoras();
    
    const template = document.getElementById('tpl-transportadora');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-transportadora não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('transp-count-badge');
    if (countBadge) countBadge.textContent = transps.length;
    
    const dateInputs = clone.querySelectorAll('input[type="date"]');
    dateInputs.forEach(input => input.value = window.SYSTEM_DATE_STR);

    let rows = transps.map(t => {
        let contatosHtml = (t.contatos && t.contatos.length > 0) ? `${t.contatos[0].nome}<br><span style="font-size:0.7rem;">${t.contatos[0].tel}</span>` : `${t.contatoNome || '-'}<br><span style="font-size:0.7rem;">${t.contatoTel || '-'}</span>`;
        let badgeContrato = t.possuiContrato === 'SIM' 
            ? `<span style="font-size:0.6rem; background:var(--eletra-aqua); color:var(--bg-petroleo); padding:2px 4px; border-radius:3px; font-weight:bold; margin-top:4px; display:inline-block;"><i class="fa-solid fa-file-signature"></i> CONTRATADA</span>` 
            : `<span style="font-size:0.6rem; background:#333; color:#888; border:1px solid #555; padding:2px 4px; border-radius:3px; margin-top:4px; display:inline-block;">FRETE SPOT</span>`;
        return `
        <tr style="border-bottom:1px solid #333;">
            <td style="padding:10px;">${t.cnpj}</td>
            <td><strong>${t.razao}</strong><br><span style="font-size:0.7rem; color:#888;">${t.fantasia || ''}</span><br>${badgeContrato}</td>
            <td>${contatosHtml}</td>
            <td>${t.rntrcValidade}<br><span style="font-size:0.7rem; color:${new Date(t.rntrcValidade) < new Date() ? '#FF3131' : '#00D4FF'}">RNTRC</span></td>
            <td style="font-size:0.7rem;">RCTR-C: ${t.seguros?.rctrc?.seguradora || '-'}<br>Frota: ${t.frotaPropriaPct || '0'}%</td>
            <td style="text-align:right;">
                <button class="mark-btn btn-edit-transp" data-id="${t.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 10px; margin-right:5px;" title="Editar"><i class="fa-solid fa-pencil"></i></button>
                <button class="mark-btn btn-del-transp" data-id="${t.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 10px;" title="Apagar"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
        `;
    }).join('');
    if (transps.length === 0) rows = `<tr><td colspan="6" style="text-align:center; padding:15px; font-style:italic;">Nenhuma parceira cadastrada.</td></tr>`;
    
    const tbody = clone.getElementById('tbody-transportadoras');
    if (tbody) tbody.innerHTML = rows;

    const mainContainer = clone.getElementById('transportadora-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                const targetId = tabBtn.getAttribute('data-target');
                if (targetId) {
                    const propsContainer = tabBtn.closest('.props-container');
                    propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                    const target = document.getElementById(targetId);
                    if(target) target.classList.add('active');
                    tabBtn.classList.add('active');
                }
                return;
            }

            if (e.target.closest('#btn-add-contato-transp')) {
                window.adicionarLinhaContatoTransp();
                return;
            }

            const zoneBtn = e.target.closest('.zone-btn');
            if (zoneBtn) {
                zoneBtn.classList.toggle('selected');
                return;
            }

            if (e.target.closest('#btn-save-transp')) {
                window.handleSaveTransportadora();
                return;
            }

            if (e.target.closest('#btn-cancel-transp')) {
                window.cancelEditMode();
                return;
            }

            const btnEdit = e.target.closest('.btn-edit-transp');
            if (btnEdit) {
                window.handleEditTransportadora(btnEdit.getAttribute('data-id'));
                return;
            }

            const btnDel = e.target.closest('.btn-del-transp');
            if (btnDel) {
                window.handleDeleteTransportadora(btnDel.getAttribute('data-id'));
                return;
            }

            const btnDelContato = e.target.closest('.btn-del-contato-transp');
            if (btnDelContato) {
                btnDelContato.closest('.contato-row').remove();
                return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 't-cnpj') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
                if (typeof window.autoFillTransp === 'function') window.autoFillTransp(e.target, 'cnpj');
            } else if (e.target.id === 't-razao') {
                if (typeof window.autoFillTransp === 'function') window.autoFillTransp(e.target, 'nome');
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.type === 'date' || e.target.type === 'file') {
                if(e.target.id.startsWith('t-val-') || e.target.id.startsWith('t-file-')) {
                    window.validateTranspDates();
                }
            }
        });
    }

    container.appendChild(clone);
    if(typeof carregarDropdownFornecedores === 'function') carregarDropdownFornecedores();
    window.adicionarLinhaContatoTransp();
    validateTranspDates();
}

window.adicionarLinhaContatoTransp = function(nome = '', tel = '', email = '') {
    const container = document.getElementById('t-contatos-container');
    const count = container.querySelectorAll('.contato-row').length;
    if (count >= 6) {
        if(typeof notify === 'function') notify("Limite máximo de 6 contatos atingido.", "warning");
        return;
    }
    const row = document.createElement('div');
    row.className = 'contato-row';
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1.5fr 1fr 1.5fr 40px';
    row.style.gap = '10px';
    row.style.marginBottom = '10px';
    row.style.alignItems = 'end';
    row.innerHTML = `
        <div class="form-row-col"><label>Nome Contato</label><input type="text" class="t-ct-nome" placeholder="Ex: João da Silva" value="${nome}"></div>
        <div class="form-row-col"><label>Telefone / Whats</label><input type="text" class="t-ct-tel" placeholder="(11) 90000-0000" value="${tel}"></div>
        <div class="form-row-col"><label>E-mail</label><input type="email" class="t-ct-email" placeholder="email@transp.com" value="${email}"></div>
        <div class="form-row-col"><button class="mark-btn btn-del-contato-transp" style="border-color:#FF3131; color:#FF3131; height:34px; width:100%;"><i class="fa-solid fa-trash"></i></button></div>
    `;
    container.appendChild(row);
}

function validateTranspDates() {
    const sysDate = new Date(SYSTEM_DATE_STR);
    const ids = ['t-val-rntrc', 't-val-rctrc', 't-val-rcdc', 't-val-rcv'];
    const idsFiles = ['t-file-rntrc', 't-file-rctrc', 't-file-rcdc', 't-file-rcv'];
    let expired = false;
    let missingDoc = false;

    ids.forEach((id, idx) => {
        const el = document.getElementById(id);
        const fileEl = document.getElementById(idsFiles[idx]);
        if (!el) return;
        
        if (new Date(el.value) < sysDate) { el.classList.add('input-error'); expired = true; }
        else { el.classList.remove('input-error'); }
        
        let hasFile = (fileEl && fileEl.files.length > 0) || (fileEl && fileEl.dataset.hasFile === "true");
        if (!hasFile) missingDoc = true;
    });
    
    const status = document.getElementById('status-card');
    if (status) {
        if (expired || missingDoc) { 
            status.style.display = 'block';
            if (expired && missingDoc) status.innerText = "ATENÇÃO: DOCS VENCIDOS E AUSENTES"; 
            else if (expired) status.innerText = "ATENÇÃO: DOC VENCIDO";
            else status.innerText = "ATENÇÃO: DOC AUSENTE";
            status.className = "status-neon inactive"; 
        } else { 
            if (status.innerText.includes("EDIÇÃO")) {
                status.style.display = 'block';
                status.className = "status-neon active"; 
            } else {
                status.style.display = 'none';
            }
        }
    }
}

async function handleSaveTransportadora() {
    const idDoc = document.getElementById('t-id-doc').value;
    const cnpj = document.getElementById('t-cnpj').value.trim();
    const razao = document.getElementById('t-razao').value.trim();
    if (!cnpj || !razao) { notify("CNPJ e Razão Social são obrigatórios!", "error"); return; }
    
    const arrayContatos = [];
    let hasDuplicate = false;
    const emailsSet = new Set();
    const telsSet = new Set();

    document.querySelectorAll('#t-contatos-container .contato-row').forEach(row => {
        const n = row.querySelector('.t-ct-nome').value.trim();
        const t = row.querySelector('.t-ct-tel').value.trim();
        const e = row.querySelector('.t-ct-email').value.trim();
        if(n || t || e) {
            if (e && emailsSet.has(e)) hasDuplicate = true;
            if (t && telsSet.has(t)) hasDuplicate = true;
            if (e) emailsSet.add(e);
            if (t) telsSet.add(t);
            arrayContatos.push({ nome: n, tel: t, email: e });
        }
    });

    if (hasDuplicate) {
        notify("Atenção: Existem contatos com e-mail ou telefone duplicados.", "error");
        return;
    }

    const zonasAtivas = Array.from(document.querySelectorAll('.zone-btn.selected')).map(btn => btn.innerText);
    
    const fRntrc = document.getElementById('t-file-rntrc');
    const fRctrc = document.getElementById('t-file-rctrc');
    const fRcdc = document.getElementById('t-file-rcdc');
    const fRcv = document.getElementById('t-file-rcv');

    const dataPayload = {
        cnpj: cnpj,
        razao: razao,
        fantasia: document.getElementById('t-fantasia').value.trim(),
        possuiContrato: document.getElementById('t-contrato').value,
        contatos: arrayContatos,
        rntrc: document.getElementById('t-rntrc').value.trim(),
        rntrcValidade: document.getElementById('t-val-rntrc').value,
        rntrcFile: fRntrc.files[0] ? fRntrc.files[0].name : (fRntrc.dataset.hasFile === "true"),
        seguros: {
            rctrc: { apolice: document.getElementById('t-rctrc').value.trim(), seguradora: document.getElementById('t-seg-rctrc').value.trim(), validade: document.getElementById('t-val-rctrc').value, hasFile: fRctrc.files[0] ? true : (fRctrc.dataset.hasFile === "true") },
            rcdc: { apolice: document.getElementById('t-rcdc').value.trim(), seguradora: document.getElementById('t-seg-rcdc').value.trim(), validade: document.getElementById('t-val-rcdc').value, hasFile: fRcdc.files[0] ? true : (fRcdc.dataset.hasFile === "true") },
            rcv: { apolice: document.getElementById('t-rcv').value.trim(), seguradora: document.getElementById('t-seg-rcv').value.trim(), validade: document.getElementById('t-val-rcv').value, hasFile: fRcv.files[0] ? true : (fRcv.dataset.hasFile === "true") }
        },
        frotaPropriaPct: document.getElementById('t-frota').value.replace('%', '').replace(/ \(.*/, '').trim() || '0',
        idadeMedia: document.getElementById('t-idade').value.replace(' anos', '').trim() || '0',
        zonas: zonasAtivas,
        cadastradoPor: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };
    if (idDoc) {
        if (!confirm(`Confirma a atualização dos dados de ${razao}?`)) return;
        const res = await StorageManager.updateTransportadora(idDoc, dataPayload);
        if (res.success) {
            notify("Atualizado com sucesso!");
            renderTransportadora(document.getElementById('workspace'));
        } else {
            notify(res.msg, "error");
        }
    } else {
        if (!confirm(`Confirma o cadastro de ${razao}?`)) return;
        const res = await StorageManager.saveTransportadora(dataPayload);
        if (res.success) {
            notify("Salvo com sucesso!");
            renderTransportadora(document.getElementById('workspace'));
        } else {
            notify(res.msg, "error");
        }
    }
}
async function handleEditTransportadora(id) {
    const t = await StorageManager.getTransportadoraById(id);
    if (!t) { notify("Erro ao carregar dados.", "error"); return; }
    document.getElementById('t-id-doc').value = t.id_doc;
    document.getElementById('t-cnpj').value = t.cnpj;
    applyCpfCnpjMask(document.getElementById('t-cnpj'));
    document.getElementById('t-razao').value = t.razao;
    document.getElementById('t-fantasia').value = t.fantasia || '';
    document.getElementById('t-contrato').value = t.possuiContrato || 'NÃO';
    
    document.getElementById('t-contatos-container').innerHTML = '';
    if (t.contatos && t.contatos.length > 0) {
        t.contatos.forEach(ct => window.adicionarLinhaContatoTransp(ct.nome, ct.tel, ct.email));
    } else {
        window.adicionarLinhaContatoTransp(t.contatoNome || '', t.contatoTel || '', '');
    }

    document.getElementById('t-rntrc').value = t.rntrc || '';
    document.getElementById('t-val-rntrc').value = t.rntrcValidade;
    
    const fRntrc = document.getElementById('t-file-rntrc');
    if(fRntrc) fRntrc.dataset.hasFile = t.rntrcFile ? "true" : "false";

    // CÁLCULO DINÂMICO DE FROTA EM TEMPO DE EDIÇÃO
    const equips = await StorageManager.getEquipamentos();
    const frotaTransp = equips.filter(e => e.cnpjVinculado === t.cnpj.replace(/\D/g, '') || e.cnpjVinculado === t.cnpj);
    let pctFrota = 0, idadeMedia = 0;

    if (frotaTransp.length > 0) {
        const currentYear = new Date().getFullYear();
        let totalIdade = 0, proprios = 0;
        frotaTransp.forEach(e => {
            totalIdade += (currentYear - (parseInt(e.anoFab) || currentYear));
            let docProp = String(e.docProprietario || '').replace(/\D/g, '');
            if (docProp === t.cnpj.replace(/\D/g, '')) proprios++;
        });
        pctFrota = ((proprios / frotaTransp.length) * 100).toFixed(0);
        idadeMedia = (totalIdade / frotaTransp.length).toFixed(1);
    }
    document.getElementById('t-frota').value = `${pctFrota}% (${frotaTransp.length} Veíc.)`;
    document.getElementById('t-idade').value = `${idadeMedia} anos`;

    if(t.seguros) {
        if(t.seguros.rctrc) {
            document.getElementById('t-rctrc').value = t.seguros.rctrc.apolice || '';
            document.getElementById('t-seg-rctrc').value = t.seguros.rctrc.seguradora || '';
            document.getElementById('t-val-rctrc').value = t.seguros.rctrc.validade;
            const f = document.getElementById('t-file-rctrc');
            if(f) f.dataset.hasFile = t.seguros.rctrc.hasFile ? "true" : "false";
        }
        if(t.seguros.rcdc) {
            document.getElementById('t-rcdc').value = t.seguros.rcdc.apolice || '';
            document.getElementById('t-seg-rcdc').value = t.seguros.rcdc.seguradora || '';
            document.getElementById('t-val-rcdc').value = t.seguros.rcdc.validade;
            const f = document.getElementById('t-file-rcdc');
            if(f) f.dataset.hasFile = t.seguros.rcdc.hasFile ? "true" : "false";
        }
        if(t.seguros.rcv) {
            document.getElementById('t-rcv').value = t.seguros.rcv.apolice || '';
            document.getElementById('t-seg-rcv').value = t.seguros.rcv.seguradora || '';
            document.getElementById('t-val-rcv').value = t.seguros.rcv.validade;
            const f = document.getElementById('t-file-rcv');
            if(f) f.dataset.hasFile = t.seguros.rcv.hasFile ? "true" : "false";
        }
    }
    document.querySelectorAll('.zone-btn').forEach(btn => {
        if (t.zonas && t.zonas.includes(btn.innerText)) btn.classList.add('selected');
        else btn.classList.remove('selected');
    });
    document.getElementById('status-card').style.display = 'block';
    document.getElementById('status-card').innerText = "EM EDIÇÃO";
    document.getElementById('status-card').className = "status-neon active";
    document.getElementById('btn-save-transp').innerText = "ATUALIZAR DADOS";
    document.getElementById('btn-save-transp').style.color = "var(--eletra-orange)";
    document.getElementById('btn-save-transp').style.borderColor = "var(--eletra-orange)";
    switchTab('geral');
    validateTranspDates();
    notify("Modo de edição ativado.", "info");
}
function cancelEditMode() {
    renderTransportadora(document.getElementById('workspace'));
}
async function handleDeleteTransportadora(id_doc) {
    if (!confirm("Deseja realmente excluir esta transportadora?")) return;
    const res = await StorageManager.deleteTransportadora(id_doc);
    if (res.success) {
        notify("Transportadora excluída.");
        renderTransportadora(document.getElementById('workspace'));
    }
}
/* --- MÓDULO EQUIPAMENTO --- */
async function renderEquipamento(container) {
    const isB2B = CURRENT_USER.role === 'TERCEIRO';
    if (!isB2B && !checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`;
        return;
    }

    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando frota...</div>';
    
    let equips = await StorageManager.getEquipamentos();
    if (isB2B) {
        const uCnpj = String(CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '');
        equips = equips.filter(e => String(e.cnpjVinculado || "").replace(/\D/g, '') === uCnpj);
    }
    
    const template = document.getElementById('tpl-equipamento');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-equipamento não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const eqCount = clone.getElementById('eq-count');
    if (eqCount) eqCount.textContent = equips.length;
    
    let htmlVinculo = '';
    if (isB2B) {
        htmlVinculo = `
            <div class="form-row-col" style="grid-column: span 2; border-left: 3px solid var(--eletra-orange); padding-left: 10px; margin-bottom:15px;">
                <label style="color:var(--eletra-orange);">Transportadora Vinculada (Sua Empresa)*</label>
                <input type="text" id="e-cnpj-vinculo" value="${window.formatarCnpjVisual ? window.formatarCnpjVisual(CURRENT_USER.cnpjVinculado) : CURRENT_USER.cnpjVinculado}" readonly style="background:#111; color:var(--eletra-orange); border-color:var(--eletra-orange); font-weight:bold; cursor:not-allowed;">
                <input type="hidden" id="e-cnpj-raw" value="${CURRENT_USER.cnpjVinculado}">
                <p style="font-size:0.65rem; color:#888; margin-top:4px;"><i class="fa-solid fa-lock"></i> Veículo será registrado sob sua responsabilidade.</p>
            </div>
        `;
    } else {
        htmlVinculo = `
            <div class="form-row-col" style="position:relative; grid-column: span 2; margin-bottom:15px;">
                <label>Vincular à Transportadora (Buscar Razão ou CNPJ)*</label>
                <input type="text" id="e-busca-transp" placeholder="Digite para buscar na base..." autocomplete="off">
                <div id="e-resultado-transp" style="position:absolute; width:100%; background:#222; border:1px solid var(--eletra-aqua); display:none; max-height:150px; overflow-y:auto; z-index:100; box-shadow: 0 4px 10px rgba(0,0,0,0.5);"></div>
                <input type="hidden" id="e-cnpj-raw">
            </div>
        `;
    }
    
    const vinculoContainer = clone.getElementById('eq-vinculo-container');
    if (vinculoContainer) vinculoContainer.innerHTML = htmlVinculo;
    
    const tbody = clone.getElementById('eq-tbody');
    if (tbody) {
        let rows = equips.map(e => `
            <tr style="border-bottom:1px solid #333;">
                <td style="padding:10px;">
                    <span style="color:var(--eletra-aqua); font-weight:bold; font-size:0.85rem;">${e.placa}</span>
                    ${e.placasReboque ? '<br><span style="font-size:0.7rem; color:#aaa;">Reb: '+e.placasReboque+'</span>' : ''}
                </td>
                <td>${e.tipo}<br><span style="font-size:0.7rem;">${e.carroceria || ''} | ${e.modelo || ''}</span></td>
                <td>${e.capacidade} kg<br><span style="font-size:0.7rem; color:#aaa;">PBT: ${e.pbt} - Tara: ${e.tara}</span><br><span style="font-size:0.7rem; color:#00D4FF;">Vol: ${e.cubagem || 0} m³</span></td>
                <td>
                    <span style="font-size:0.75rem;">${e.proprietario || '-'}</span><br>
                    <span style="font-size:0.65rem; color:#888;">Doc: ${e.docProprietario || ''}</span><br>
                    <span style="font-size:0.65rem; color:#FF8200;">Vínculo: ${e.cnpjVinculado || 'N/A'}</span>
                </td>
                <td style="text-align:right;">
                    <button class="mark-btn btn-edit-eq" style="border-color:#00D4FF; color:#00D4FF; padding:4px 10px; margin-right:5px;" data-id="${e.id_doc}" title="Editar"><i class="fa-solid fa-pencil"></i></button>
                    ${!isB2B ? `<button class="mark-btn btn-del-eq" style="border-color:#FF3131; color:#FF3131; padding:4px 10px;" data-id="${e.id_doc}" title="Excluir"><i class="fa-solid fa-trash"></i></button>` : ''}
                </td>
            </tr>
        `).join('');
        if (equips.length === 0) rows = `<tr><td colspan="5" style="text-align:center; padding:15px; font-style:italic;">Nenhum veículo cadastrado.</td></tr>`;
        tbody.innerHTML = rows;
    }
    
    const mainContainer = clone.getElementById('equipamento-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                const targetId = tabBtn.getAttribute('data-target');
                if (targetId) {
                    const propsContainer = tabBtn.closest('.props-container');
                    propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                    const target = document.getElementById(targetId);
                    if(target) target.classList.add('active');
                    tabBtn.classList.add('active');
                }
                return;
            }
            
            const editBtn = e.target.closest('.btn-edit-eq');
            if (editBtn) {
                const id = editBtn.getAttribute('data-id');
                window.handleEditEquipamento(id);
                return;
            }
            
            const delBtn = e.target.closest('.btn-del-eq');
            if (delBtn) {
                const id = delBtn.getAttribute('data-id');
                window.handleDeleteEquipamento(id);
                return;
            }
            
            const saveBtn = e.target.closest('#btn-save-eq');
            if (saveBtn) {
                window.handleSaveEquipamento();
                return;
            }
            
            const cancelBtn = e.target.closest('#btn-cancel-eq');
            if (cancelBtn) {
                window.renderEquipamento(document.getElementById('workspace'));
                return;
            }
        });
        
        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'e-placa') {
                e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
            } else if (e.target.id === 'e-placas-reboque') {
                e.target.value = e.target.value.toUpperCase();
            } else if (e.target.id === 'e-doc-prop') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
            } else if (e.target.id === 'e-pbt' || e.target.id === 'e-tara') {
                window.calcCapacidade();
            }
        });
        
        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'e-tipo') {
                window.updateEixosEquipamento();
                window.checkReboqueRequirement();
            }
        });
        
        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'e-busca-transp') {
                if (typeof window.buscarTranspParaVeiculo === 'function') {
                    window.buscarTranspParaVeiculo(e.target.value);
                }
            }
        });
    }
    
    container.appendChild(clone);
}
window.updateEixosEquipamento = function() {
    const tipo = document.getElementById('e-tipo').value;
    const eixosMap = {
        'Moto': 'Não se aplica', 'Passeio': 'Não se aplica', 'Caminhonete': 'Não se aplica', 'Pick Up': 'Não se aplica',
        'Utilitário': '2 Eixos', 'VUC': '2 Eixos', '3/4': '2 Eixos', 'Toco': '2 Eixos',
        'Truck': '3 Eixos', 'Bitruck': '4 Eixos', 'Carreta': '5/6 Eixos'
    };
    document.getElementById('e-eixos').value = eixosMap[tipo] || '';
}
// Lógica de Cálculo de Capacidade
function calcCapacidade() {
    const pbt = parseFloat(document.getElementById('e-pbt').value) || 0;
    const tara = parseFloat(document.getElementById('e-tara').value) || 0;
    const liq = pbt - tara;
    document.getElementById('e-cap').value = liq > 0 ? liq : 0;
}
// Validação visual de carreta
function checkReboqueRequirement() {
    const tipo = document.getElementById('e-tipo').value;
    const lblReb = document.querySelector('label[for="e-placas-reboque"]'); 
    const inputReb = document.getElementById('e-placas-reboque');
    if (tipo === 'Carreta') {
        if(lblReb) lblReb.style.color = '#FF8200';
        inputReb.placeholder = "OBRIGATÓRIO: Placa1 / Placa2";
    } else {
        if(lblReb) lblReb.style.color = '#aaa';
        inputReb.placeholder = "Opcional";
    }
    suggestTara(); 
}
//Sugerir Tara de veículos
function suggestTara() {
    const tipo = document.getElementById('e-tipo').value;
    const fieldTara = document.getElementById('e-tara');
    if(fieldTara.value) return;
    const taras = {
        'Pick Up': 1100,
        'Utilitário':2000,
        'VUC': 2000,
        '3/4': 4000,
        'Toco': 6000,
        'Truck': 8500,
        'Bitruck': 10500,
        'Carreta': 16000
    };
    if(taras[tipo]) {
        fieldTara.value = taras[tipo];
        calcCapacidade();
    }
}
// Salvar Equipamento (Agora com validação B2B)
async function handleSaveEquipamento() {
    const isB2B = CURRENT_USER.role === 'TERCEIRO';
    const idDoc = document.getElementById('e-id-doc').value;
    const cnpjVinculado = document.getElementById('e-cnpj-raw').value.replace(/\D/g, '');
    const placa = document.getElementById('e-placa').value.trim();
    const tipo = document.getElementById('e-tipo').value;
    const carroceria = document.getElementById('e-carroceria').value;
    const placasReb = document.getElementById('e-placas-reboque').value.trim();
    const prop = document.getElementById('e-proprietario').value.trim();
    const docProp = document.getElementById('e-doc-prop').value.trim();
    if (!cnpjVinculado) { notify("A Transportadora vinculada é obrigatória.", "error"); return; }
    if (!placa || !tipo || !prop || !docProp || !document.getElementById('e-renavam').value.trim()) { 
        notify("Placa, Tipo, Proprietário, Doc e Renavam são obrigatórios.", "error"); 
        return; 
    }
    if (tipo === 'Carreta' && !placasReb) {
        notify("Para CARRETA, é obrigatório informar as placas dos reboques.", "error");
        document.getElementById('e-placas-reboque').focus();
        return;
    }
    const payload = {
        placa: placa,
        placasReboque: placasReb,
        tipo: tipo,
        carroceria: carroceria, 
        marca: document.getElementById('e-marca').value.trim(),
        modelo: document.getElementById('e-modelo').value.trim(),
        anoFab: document.getElementById('e-ano-fab').value.trim(),
        anoMod: document.getElementById('e-ano-mod').value.trim(),
        proprietario: prop,
        docProprietario: docProp,
        renavam: document.getElementById('e-renavam').value.trim(), 
        rntrcProp: document.getElementById('e-rntrc-prop').value.trim(), 
        pbt: parseFloat(document.getElementById('e-pbt').value) || 0,
        tara: parseFloat(document.getElementById('e-tara').value) || 0,
        capacidade: parseFloat(document.getElementById('e-cap').value) || 0,
        cubagem: parseFloat(document.getElementById('e-cubagem').value) || 0, 
        cnpjVinculado: cnpjVinculado,
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };
    if (idDoc) {
        if (!confirm(`Atualizar cadastro do veículo ${placa}?`)) return;
        const res = await StorageManager.updateEquipamento(idDoc, payload);
        if (res.success) { notify("Cadastro atualizado!"); renderEquipamento(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    } else {
        if (!confirm(`Confirmar cadastro do veículo ${placa}?`)) return;
        const res = await StorageManager.saveEquipamento(payload);
        if (res.success) { notify("Veículo cadastrado!"); renderEquipamento(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    }
}
// Editar Equipamento (Preenche campo oculto se for Eletra)
async function handleEditEquipamento(id) {
    const e = await StorageManager.getEquipamentoById(id);
    if (!e) return;
    document.getElementById('e-id-doc').value = e.id_doc;
    document.getElementById('e-placa').value = e.placa;
    document.getElementById('e-placas-reboque').value = e.placasReboque || '';
    document.getElementById('e-tipo').value = e.tipo;
    document.getElementById('e-carroceria').value = e.carroceria || '';
    document.getElementById('e-marca').value = e.marca || '';
    document.getElementById('e-modelo').value = e.modelo || '';
    document.getElementById('e-ano-fab').value = e.anoFab || '';
    document.getElementById('e-ano-mod').value = e.anoMod || '';
    document.getElementById('e-proprietario').value = e.proprietario || '';
    document.getElementById('e-doc-prop').value = e.docProprietario || '';
    document.getElementById('e-renavam').value = e.renavam || '';
    document.getElementById('e-rntrc-prop').value = e.rntrcProp || '';
    document.getElementById('e-pbt').value = e.pbt || '';
    document.getElementById('e-tara').value = e.tara || '';
    document.getElementById('e-cap').value = e.capacidade || '';
    document.getElementById('e-cubagem').value = e.cubagem || '';
    // Tratativa B2B
    if (CURRENT_USER.role !== 'TERCEIRO') {
        document.getElementById('e-cnpj-raw').value = e.cnpjVinculado || '';
        document.getElementById('e-busca-transp').value = e.cnpjVinculado || ''; // Popula o search com o CNPJ
    }
    document.getElementById('eq-status-card').style.display = "block";
    document.getElementById('eq-status-card').innerText = "EM EDIÇÃO";
    document.getElementById('eq-status-card').className = "status-neon active";
    document.getElementById('btn-save-eq').innerText = "ATUALIZAR DADOS";
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('eq-geral').classList.add('active');
    document.getElementById('tab-eq-geral').classList.add('active');
    window.checkReboqueRequirement();
    notify("Editando veículo " + e.placa, "info");
}
// Helper para usuários Eletra buscarem a transportadora
window.buscarTranspParaVeiculo = async function(termo) {
    const lista = document.getElementById('e-resultado-transp');
    if (!termo || termo.length < 3) { lista.style.display = 'none'; return; }
    const transportadoras = await StorageManager.getTransportadoras();
    const t = termo.toLowerCase();
    const filtrados = transportadoras.filter(f => 
        (f.razao && f.razao.toLowerCase().includes(t)) || 
        (f.cnpj && f.cnpj.includes(t))
    ).slice(0, 10);
    if (filtrados.length > 0) {
        lista.innerHTML = filtrados.map(f => `
            <div style="padding:10px 15px; border-bottom:1px solid #333; cursor:pointer;" 
                 onclick="document.getElementById('e-busca-transp').value = '${f.razao}'; document.getElementById('e-cnpj-raw').value = '${f.cnpj}'; document.getElementById('e-resultado-transp').style.display='none';" 
                 onmouseover="this.style.background='#333'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${f.cnpj}</strong> - ${f.razao}
            </div>`
        ).join('');
        lista.style.display = 'block';
    } else {
        lista.style.display = 'none';
    }
}
//CRUD Deletar equipamento
async function handleDeleteEquipamento(id) {
    if(!confirm("Remover este veículo da base?")) return;
    await StorageManager.deleteEquipamento(id);
    notify("Cadastro removido.");
    renderEquipamento(document.getElementById('workspace'));
}
/* --- MÓDULO CLIENTE (CRUD COMPLETO E MATRIZ LOGÍSTICA) --- */
// Função auxiliar para desenhar o HTML das linhas do cliente
window.gerarLinhasClientesHtml = function(lista) {
    if (!lista || lista.length === 0) return `<tr><td colspan="5" style="text-align:center; padding:15px; font-style:italic;">Nenhum cliente encontrado.</td></tr>`;
    return lista.map(c => {
        // Lê o contato principal do array de contatos ou faz fallback para o modelo antigo
        let nomePrincipal = (c.contatos && c.contatos.length > 0) ? c.contatos[0].nome : (c.contatoNome || '-');
        let telPrincipal = (c.contatos && c.contatos.length > 0) ? c.contatos[0].tel : (c.contatoTel || '-');
        // Validador Visual de Geolocalização
        let geoAction = (c.lat && c.lng) 
            ? `<span style="font-size:0.65rem; color:#39FF14; background:rgba(57,255,20,0.05); border:1px solid #39FF14; padding:4px 8px; border-radius:3px; font-weight:bold;"><i class="fa-solid fa-check-circle"></i> GEO OK</span>`
            : `<button class="mark-btn btn-geo-cli" data-id="${c.id_doc}" style="border-color:#FF8200; color:#FF8200; font-size:0.65rem; padding:4px 8px; font-weight:bold; box-shadow: 0 0 8px rgba(255,130,0,0.2);" title="Aviso: Sem coordenadas cadastradas. Clique para buscar via satélite."><i class="fa-solid fa-location-dot"></i> VALIDAR GEO</button>`;
        return `
        <tr style="border-bottom:1px solid #333;">
            <td style="padding:10px;">${c.documento}</td>
            <td>
                <strong style="color:var(--text-white);">${c.razao}</strong><br>
                <span style="font-size:0.75rem; color:var(--eletra-orange); font-weight:bold;">📍 ${c.fantasia || c.apelido || 'Matriz'}</span>
            </td>
            <td><span style="font-size:0.75rem; color:#bbb;">${c.rua}, ${c.numero || 'S/N'}<br>${c.cidade || '-'} / ${c.uf || '-'}</span></td>
            <td><span style="font-size:0.75rem;">${nomePrincipal}<br>${telPrincipal}</span></td>
            <td style="text-align:right;">
                ${geoAction}
                <button class="mark-btn btn-edit-cli" data-id="${c.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; margin-left:5px;" title="Enriquecer Ficha Logística"><i class="fa-solid fa-pencil"></i></button>
                <button class="mark-btn btn-del-cli" data-id="${c.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px;" title="Excluir Registro"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
        `;
    }).join('');
}
window.filtrarClientesRapido = function(termo) {
    const tbody = document.getElementById('tbody-clientes');
    if (!tbody || !window.clientesCacheGlobal) return;
    if (!termo || termo.length < 2) {
        tbody.innerHTML = window.gerarLinhasClientesHtml(window.clientesCacheGlobal.slice(0, 50));
        return;
    }
    const t = termo.toLowerCase();
    const filtrados = window.clientesCacheGlobal.filter(c => 
        (c.razao && c.razao.toLowerCase().includes(t)) || 
        (c.documento && c.documento.includes(t)) ||
        (c.fantasia && c.fantasia.toLowerCase().includes(t)) ||
        (c.apelido && c.apelido.toLowerCase().includes(t))
    ).slice(0, 50);
    
    tbody.innerHTML = window.gerarLinhasClientesHtml(filtrados);
}
async function renderCliente(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`; return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando base otimizada de clientes...</div>';
    const clientes = await StorageManager.getClientes();    
    window.clientesCacheGlobal = clientes;
    let top50Rows = window.gerarLinhasClientesHtml(clientes.slice(0, 50));
    
    const template = document.getElementById('tpl-cliente');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-cliente não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('cli-count-badge');
    if (countBadge) countBadge.textContent = `(${clientes.length})`;
    
    const tbody = clone.getElementById('tbody-clientes');
    if (tbody) tbody.innerHTML = top50Rows;
    
    const mainContainer = clone.getElementById('cliente-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                if (tabBtn.id === 'btn-import-clientes-click') {
                    document.getElementById('file-import-clientes').click();
                } else {
                    const targetId = tabBtn.getAttribute('data-target');
                    if (targetId) {
                        const propsContainer = tabBtn.closest('.props-container');
                        propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                        propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                        const target = document.getElementById(targetId);
                        if(target) target.classList.add('active');
                        tabBtn.classList.add('active');
                    }
                }
                return;
            }
            
            if (e.target.closest('#btn-limpar-ficha-cli') || e.target.closest('#btn-cancel-cli')) {
                window.limparFormularioCliente();
                return;
            }
            
            if (e.target.closest('#btn-add-contato-cli')) {
                window.adicionarLinhaContatoCliente();
                return;
            }
            
            const veicBtn = e.target.closest('.veic-btn');
            if (veicBtn) {
                veicBtn.classList.toggle('selected');
                return;
            }
            
            if (e.target.closest('#btn-save-cli')) {
                window.handleSaveCliente();
                return;
            }
            
            const btnGeo = e.target.closest('.btn-geo-cli');
            if (btnGeo) {
                window.validarGeolocalizacaoCliente(btnGeo.getAttribute('data-id'));
                return;
            }
            
            const btnEdit = e.target.closest('.btn-edit-cli');
            if (btnEdit) {
                window.handleEditCliente(btnEdit.getAttribute('data-id'));
                return;
            }
            
            const btnDel = e.target.closest('.btn-del-cli');
            if (btnDel) {
                window.handleDeleteCliente(btnDel.getAttribute('data-id'));
                return;
            }
            
            const btnDelContato = e.target.closest('.btn-del-contato-cli');
            if (btnDelContato) {
                btnDelContato.closest('.contato-row').remove();
                return;
            }
            
            const btnSelCli = e.target.closest('.btn-selecionar-cli');
            if (btnSelCli) {
                window.selecionarClienteEdicao(btnSelCli.getAttribute('data-id'));
                return;
            }
        });
        
        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'c-doc') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
            }
        });
        
        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'cli-busca-edicao') {
                window.buscarClienteEdicao(e.target.value);
            } else if (e.target.id === 'filtro-cliente-rapido') {
                window.filtrarClientesRapido(e.target.value);
            }
        });
        
        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'file-import-clientes') {
                window.handleImportClientes(e);
            }
        });
    }
    
    container.appendChild(clone);
    window.adicionarLinhaContatoCliente(); // Adiciona uma linha em branco por padrão
}
// Consumo de API Externa (ViaCEP) para facilitar cadastro
async function buscaCepCliente() {
    let cep = document.getElementById('c-cep').value.replace(/\D/g, '');
    if (cep.length === 8) {
        try {
            let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
            let data = await response.json();
            if (!data.erro) {
                // Preenche os campos bloqueados de leitura
                document.getElementById('c-rua').value = data.logradouro || '';
                document.getElementById('c-bairro').value = data.bairro || '';
                document.getElementById('c-cidade').value = data.localidade || '';
                document.getElementById('c-uf').value = data.uf || '';
                // Move o foco para o número caso não seja readonly
                let numField = document.getElementById('c-num');
                if(!numField.readOnly) numField.focus();
            } else {
                notify("CEP não encontrado na base dos Correios.", "error");
            }
        } catch(e) {
            console.error("Falha no ViaCEP:", e);
            notify("Erro de conexão ao buscar o CEP.", "error");
        }
    }
}
/* --- MECÂNICA DE ENRIQUECIMENTO DE CLIENTES --- */
window.buscarClienteEdicao = function(termo) {
    const lista = document.getElementById('cli-resultado-busca');
    if (!termo || termo.length < 3) { lista.style.display = 'none'; return; }
    const t = termo.toLowerCase();
    const filtrados = window.clientesCacheGlobal.filter(c => 
        (c.razao && c.razao.toLowerCase().includes(t)) || 
        (c.documento && c.documento.includes(t)) ||
        (c.fantasia && c.fantasia.toLowerCase().includes(t))
    ).slice(0, 15);
    if (filtrados.length > 0) {
        lista.innerHTML = filtrados.map(c => `
            <div class="btn-selecionar-cli" data-id="${c.id_doc}" style="padding:12px 15px; border-bottom:1px solid #333; cursor:pointer;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${c.documento}</strong> - <span style="color:#fff;">${c.razao}</span><br>
                <span style="font-size:0.75rem; color:var(--eletra-orange);">📍 Local: ${c.fantasia || 'Principal'}</span>
            </div>
        `).join('');
    } else {
        lista.innerHTML = '<div style="padding:15px; color:#888; text-align:center;">Nenhum cliente ou filial encontrado com este termo.</div>';
    }
    lista.style.display = 'block';
}
window.selecionarClienteEdicao = function(id) {
    document.getElementById('cli-resultado-busca').style.display = 'none';
    document.getElementById('cli-busca-edicao').value = '';
    handleEditCliente(id);
}
window.limparFormularioCliente = function() {
    document.getElementById('c-id-doc').value = '';
    document.querySelectorAll('#cli-geral input').forEach(inp => inp.value = '');
    document.getElementById('c-contatos-container').innerHTML = '';
    window.adicionarLinhaContatoCliente(); // Reset para 1 linha
    document.getElementById('cli-status-card').style.display = "none";
    document.getElementById('btn-save-cli').innerText = "SALVAR NOVO CLIENTE";
    document.querySelectorAll('.veic-btn').forEach(btn => btn.classList.remove('selected'));
    notify("Formulário limpo e pronto.", "info");
}
window.adicionarLinhaContatoCliente = function(nome = '', tel = '', email = '') {
    const container = document.getElementById('c-contatos-container');
    const row = document.createElement('div');
    row.className = 'contato-row';
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1.5fr 1fr 1.5fr 40px';
    row.style.gap = '10px';
    row.style.marginBottom = '10px';
    row.style.alignItems = 'end';
    row.innerHTML = `
        <div class="form-row-col"><label>Nome Contato</label><input type="text" class="c-ct-nome" placeholder="Ex: João da Silva" value="${nome}"></div>
        <div class="form-row-col"><label>Telefone / Whats</label><input type="text" class="c-ct-tel" placeholder="(11) 90000-0000" value="${tel}"></div>
        <div class="form-row-col"><label>E-mail</label><input type="email" class="c-ct-email" placeholder="email@cliente.com" value="${email}"></div>
        <div class="form-row-col"><button class="mark-btn btn-del-contato-cli" style="border-color:#FF3131; color:#FF3131; height:34px; width:100%;" title="Remover Contato"><i class="fa-solid fa-trash"></i></button></div>
    `;
    container.appendChild(row);
}
async function handleSaveCliente() {
    const idDoc = document.getElementById('c-id-doc').value;
    const documento = document.getElementById('c-doc').value.replace(/\D/g, '');
    const razao = document.getElementById('c-razao').value.trim();
    if (!documento || !razao) { notify("CNPJ e Razão Social são obrigatórios.", "error"); return; }
    // Coleta todos os contatos preenchidos do Array dinâmico
    const arrayContatos = [];
    document.querySelectorAll('#c-contatos-container .contato-row').forEach(row => {
        const n = row.querySelector('.c-ct-nome').value.trim();
        const t = row.querySelector('.c-ct-tel').value.trim();
        const e = row.querySelector('.c-ct-email').value.trim();
        if(n || t || e) arrayContatos.push({ nome: n, tel: t, email: e });
    });
    const veiculosAceitos = Array.from(document.querySelectorAll('.veic-btn.selected')).map(btn => btn.innerText);
    const payload = {
        documento: documento,
        ie: document.getElementById('c-ie').value.trim(),
        razao: razao,
        fantasia: document.getElementById('c-fantasia').value.trim(),
        apelido: document.getElementById('c-fantasia').value.trim(), // Reflete o sufixo END2, END3
        // O endereço vem do form (que estava como readonly), preservando a integridade
        cep: document.getElementById('c-cep').value.trim(),
        rua: document.getElementById('c-rua').value.trim(),
        numero: document.getElementById('c-num').value.trim(),
        bairro: document.getElementById('c-bairro').value.trim(),
        cidade: document.getElementById('c-cidade').value.trim(),
        uf: document.getElementById('c-uf').value.toUpperCase(),
        contatos: arrayContatos, // Novo formato de Array Substituto
        horarioRecebimento: document.getElementById('c-horario').value.trim(),
        metodoAgendamento: document.getElementById('c-metodo-agendamento').value,
        sobreposicao: document.getElementById('c-sobreposicao').value,
        dimensoes: document.getElementById('c-dimensoes').value.trim(),
        palete: document.getElementById('c-palete').value.trim(),
        veiculosPermitidos: veiculosAceitos,
        obsLogistica: document.getElementById('c-obs-logistica').value.trim(),
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    }
    if (idDoc) {
        if (!confirm(`Atualizar ficha logística de ${razao}?`)) return;
        const res = await StorageManager.updateCliente(idDoc, payload);
        if (res.success) { notify("Ficha enriquecida com sucesso!"); renderCliente(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    } else {
        if (!confirm(`Deseja criar um cliente manualmente fora da integração do Protheus?`)) return;
        const res = await StorageManager.saveCliente(payload);
        if (res.success) { notify("Cliente manual salvo!"); renderCliente(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    }
}
async function handleEditCliente(id) {
    const c = await StorageManager.getClienteById(id);
    if (!c) return;
    document.getElementById('c-id-doc').value = c.id_doc;
    const docInput = document.getElementById('c-doc');
    docInput.value = c.documento;
    if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(docInput);
    document.getElementById('c-ie').value = c.ie || '';
    document.getElementById('c-razao').value = c.razao;
    document.getElementById('c-fantasia').value = c.fantasia || c.apelido || '';
    document.getElementById('c-cep').value = c.cep || '';
    document.getElementById('c-rua').value = c.rua || '';
    document.getElementById('c-num').value = c.numero || '';
    document.getElementById('c-bairro').value = c.bairro || '';
    document.getElementById('c-cidade').value = c.cidade || '';
    document.getElementById('c-uf').value = c.uf || '';
    // Processamento Dinâmico dos Contatos
    document.getElementById('c-contatos-container').innerHTML = ''; // Limpa as linhas atuais
    if (c.contatos && c.contatos.length > 0) {
        c.contatos.forEach(ct => window.adicionarLinhaContatoCliente(ct.nome, ct.tel, ct.email));
    } else {
        // Fallback caso seja um cliente antigo que só tinha os campos isolados
        window.adicionarLinhaContatoCliente(c.contatoNome || '', c.contatoTel || '', c.contatoEmail || '');
    }
    document.getElementById('c-horario').value = c.horarioRecebimento || '';
    document.getElementById('c-metodo-agendamento').value = c.metodoAgendamento || '';
    document.getElementById('c-sobreposicao').value = c.sobreposicao || 'SIM';
    document.getElementById('c-dimensoes').value = c.dimensoes || '';
    document.getElementById('c-palete').value = c.palete || '';
    document.getElementById('c-obs-logistica').value = c.obsLogistica || '';
    document.querySelectorAll('.veic-btn').forEach(btn => {
        if (c.veiculosPermitidos && c.veiculosPermitidos.includes(btn.innerText)) { btn.classList.add('selected'); } 
        else { btn.classList.remove('selected'); }
    });
    document.getElementById('cli-status-card').style.display = "block";
    document.getElementById('cli-status-card').innerText = "EM EDIÇÃO (ENRIQUECIMENTO LOGÍSTICO)";
    document.getElementById('cli-status-card').className = "status-neon active";
    document.getElementById('btn-save-cli').innerText = "ATUALIZAR FICHA DO CLIENTE";
    notify(`Ficha de ${c.fantasia || c.razao} carregada.`, "info");
}
async function handleDeleteCliente(id) {
    if(!confirm("Atenção: Ao apagar este cadastro, o sistema perderá as referências de histórico de entrega desta filial. Deseja prosseguir?")) return;
    await StorageManager.deleteCliente(id);
    notify("Cliente apagado com sucesso.");
    renderCliente(document.getElementById('workspace'));
}

// Redireciona e auto-preenche o formulário de Itinerários
window.redirecionarParaItinerariosManual = function(cliente) {
    renderItinerarios(document.getElementById('workspace')).then(() => {
        document.querySelector('input[name="iti-tipo-entidade"][value="CLI"]').checked = true;
        document.getElementById('iti-busca-entidade').value = cliente.razao;
        document.getElementById('iti-vinculo-id').value = cliente.documento;
        document.getElementById('iti-nome-ponto').value = cliente.fantasia || cliente.apelido || cliente.razao;
        document.getElementById('iti-cep-origem').value = cliente.cep || '';
        document.getElementById('iti-rua').value = cliente.rua || '';
        document.getElementById('iti-num').value = cliente.numero || '';
        document.getElementById('iti-bairro').value = cliente.bairro || '';
        if (cliente.cidade && cliente.uf) {
            document.getElementById('iti-cid-origem').value = `${cliente.cidade} / ${cliente.uf}`;
        }
        // Variáveis ocultas para saber que não é um endereço novo, apenas ajuste do existente
        let hiddenJson = document.getElementById('iti-cliente-original-json');
        if(hiddenJson) hiddenJson.value = JSON.stringify(cliente);
        let hiddenNew = document.getElementById('iti-is-new-address');
        if(hiddenNew) hiddenNew.value = "false";
        notify("Ajuste as informações e clique no mapa para capturar a coordenada exata.", "info");
        // Tenta abrir o mapa na cidade
        if(cliente.cidade) window.validarGeolocalizacaoPonto();
    });
}
window.handleImportClientes = function(event) {
    const fileInput = event.target;
    const file = fileInput.files[0];
    if (!file) return;
    
    if (typeof notify === 'function') notify("Analisando o arquivo de Clientes (Protheus)... Aguarde.", "info");

    const isText = file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.txt');

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            let jsonData = [];

            // BIFURCAÇÃO: Processamento de Texto Puro com suporte a ISO-8859-1 (Acentos pt-BR)
            if (isText) {
                let text = e.target.result.replace(/^\uFEFF/, '').replace(/\0/g, '');
                let lines = text.split(/\r?\n/);
                const separator = text.includes(';') ? ';' : (text.includes('\t') ? '\t' : ',');
                
                let headerIndex = -1;
                let headers = [];
                for (let i = 0; i < Math.min(10, lines.length); i++) {
                    if (!lines[i].trim()) continue;
                    let cols = lines[i].split(separator).map(c => c.trim().replace(/^"|"$/g, '').toUpperCase());
                    if (cols.includes('CNPJ/CPF') || cols.includes('NOME')) {
                        headerIndex = i;
                        headers = cols;
                        break;
                    }
                }
                
                if (headerIndex === -1) {
                    if (typeof notify === 'function') notify("Cabeçalho inválido no arquivo CSV/TXT.", "error");
                    return;
                }
                
                for (let i = headerIndex + 1; i < lines.length; i++) {
                    if (!lines[i].trim()) continue;
                    let cols = lines[i].split(separator).map(c => c.trim().replace(/^"|"$/g, ''));
                    let row = {};
                    headers.forEach((h, idx) => { row[h.toUpperCase()] = cols[idx] || ""; });
                    jsonData.push(row);
                }
            } 
            // BIFURCAÇÃO: Processamento Binário de Planilhas (SheetJS)
            else {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
                jsonData = rawJson.map(row => {
                    let normalizedRow = {};
                    for (let key in row) {
                        normalizedRow[key.trim().toUpperCase()] = row[key];
                    }
                    return normalizedRow;
                });
            }

            if (jsonData.length === 0) {
                if (typeof notify === 'function') notify("O arquivo anexado está vazio.", "error");
                return;
            }

            // Validação de colunas Case-Insensitive e à prova de espaços
            const colunasArquivo = Object.keys(jsonData[0]);
            const templateRequerido = ["CNPJ/CPF", "CODIGO", "LOJA", "NOME", "NOME FANTASIA", "ENDERECO", "BAIRRO", "CEP", "ESTADO", "MUNICIPIO", "DDD", "TELEFONE 1", "TELEFONE 2", "TELEFONE 3", "END.ENTREGA2", "END.ENTREGA3", "END.ENTREGA4", "END.ENTREGA5"];
            
            const missing = templateRequerido.filter(col => !colunasArquivo.includes(col));
            if (missing.length > 0) {
                if (typeof notify === 'function') notify("Arquivo inválido! Faltam as colunas obrigatórias: " + missing.join(', '), "error");
                return;
            }

            const workspace = document.getElementById('workspace');
            if (workspace) workspace.innerHTML = `<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Sincronizando com a base do ERP...</div>`;

            // Busca CNPJs já existentes na coleção clientes
            const snapExistentes = await db.collection('clientes').get();
            const cnpjExistentes = new Set();
            snapExistentes.forEach(doc => cnpjExistentes.add(doc.data().cnpj || doc.data().documento));

            const timestamp = new Date().toISOString();
            const novosClientes = [];
            const mapProcessados = new Set();

            jsonData.forEach(row => {
                let rawCnpj = String(row["CNPJ/CPF"] || "").replace(/\D/g, '');
                if (rawCnpj.length !== 11 && rawCnpj.length !== 14) return;

                // Ignora se o CNPJ já está salvo no banco de dados ou se já passou na planilha
                if (cnpjExistentes.has(rawCnpj) || mapProcessados.has(rawCnpj)) return;

                novosClientes.push({
                    // Chaves Protheus / Padrão
                    cnpj: rawCnpj,
                    codigo: String(row["CODIGO"] || "").trim(),
                    loja: String(row["LOJA"] || "").trim(),
                    nome: String(row["NOME"] || "NÃO INFORMADO").trim().toUpperCase(),
                    nomeFantasia: String(row["NOME FANTASIA"] || "").trim(),
                    endereco: String(row["ENDERECO"] || "").trim(),
                    bairro: String(row["BAIRRO"] || "").trim(),
                    cep: String(row["CEP"] || "").trim(),
                    estado: String(row["ESTADO"] || "").trim().toUpperCase(),
                    municipio: String(row["MUNICIPIO"] || "").trim(),
                    ddd: String(row["DDD"] || "").trim(),
                    telefone1: String(row["TELEFONE 1"] || "").trim(),
                    telefone2: String(row["TELEFONE 2"] || "").trim(),
                    telefone3: String(row["TELEFONE 3"] || "").trim(),
                    endEntrega2: String(row["END.ENTREGA2"] || "").trim(),
                    endEntrega3: String(row["END.ENTREGA3"] || "").trim(),
                    endEntrega4: String(row["END.ENTREGA4"] || "").trim(),
                    endEntrega5: String(row["END.ENTREGA5"] || "").trim(),
                    
                    // Chaves de compatibilidade com a UI do EletraLog Clientes
                    documento: rawCnpj,
                    razao: String(row["NOME"] || "NÃO INFORMADO").trim().toUpperCase(),
                    razaoSocial: String(row["NOME"] || "NÃO INFORMADO").trim().toUpperCase(),
                    fantasia: String(row["NOME FANTASIA"] || "").trim(),
                    apelido: String(row["NOME FANTASIA"] || "").trim(),
                    rua: String(row["ENDERECO"] || "").trim(),
                    cidade: String(row["MUNICIPIO"] || "").trim(),
                    uf: String(row["ESTADO"] || "").trim().toUpperCase(),
                    contatoTel: String(row["TELEFONE 1"] || "").trim(),

                    user: typeof CURRENT_USER !== 'undefined' && CURRENT_USER ? CURRENT_USER.name : 'Sistema ERP',
                    timestamp: timestamp
                });
                
                mapProcessados.add(rawCnpj);
            });

            if (novosClientes.length === 0) {
                if (typeof notify === 'function') notify("Ação Concluída. Todos os clientes desta planilha já constam na base e foram preservados.", "info");
                if (typeof renderCliente === 'function') renderCliente(document.getElementById('workspace'));
                return;
            }

            if (!confirm(`Validação concluída com sucesso!\nForam identificados ${novosClientes.length} NOVOS clientes.\n\nDeseja importá-los para a base de Clientes?`)) {
                if (typeof renderCliente === 'function') renderCliente(document.getElementById('workspace'));
                return;
            }

            // Transaciona os novos clientes na coleção "clientes" em lotes de 490
            let batches = [];
            let currentBatch = db.batch();
            let count = 0;
            
            for (let i = 0; i < novosClientes.length; i++) {
                const cli = novosClientes[i];
                const docRef = db.collection('clientes').doc(cli.cnpj);
                currentBatch.set(docRef, cli, { merge: true });
                count++;
                if (count === 490) {
                    batches.push(currentBatch);
                    currentBatch = db.batch();
                    count = 0;
                }
            }
            if (count > 0) batches.push(currentBatch);
            
            for (let batch of batches) {
                await batch.commit();
            }

            if (typeof notify === 'function') notify(`Sucesso! ${novosClientes.length} clientes fiscais inseridos na base.`, "success");
            if (typeof renderCliente === 'function') renderCliente(document.getElementById('workspace'));

        } catch (err) { 
            console.error(err); 
            if (typeof notify === 'function') notify("Falha ao processar: " + err.message, "error"); 
            if (typeof renderCliente === 'function') renderCliente(document.getElementById('workspace'));
        } finally {
            fileInput.value = '';
        }
    };
    
    // Aciona a leitura conforme o tipo de arquivo identificado
    if (isText) {
        reader.readAsText(file, 'ISO-8859-1');
    } else {
        reader.readAsArrayBuffer(file);
    }
}
/* --- MÓDULO MOTORISTA (GERENCIAMENTO DE RISCO & CNH) --- */
async function renderMotorista(container) {
    const isB2B = CURRENT_USER.role === 'TERCEIRO';
    if (!isB2B && !checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`;
        return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando motoristas...</div>';
        let [motoristas, transps] = await Promise.all([
        StorageManager.getMotoristas(),
        StorageManager.getTransportadoras()
    ]);
    if (isB2B) {
        const uCnpj = String(CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '');
        motoristas = motoristas.filter(m => String(m.cnpjVinculado || "").replace(/\D/g, '') === uCnpj);
    }
    
    const transpOptions = transps.map(t => `<option value="${t.razao}" data-cnpj="${t.cnpj.replace(/\D/g, '')}">${t.razao}</option>`).join('');
    const sysDate = new Date(SYSTEM_DATE_STR);
    
    const template = document.getElementById('tpl-motorista');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-motorista não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('mot-count-badge');
    if (countBadge) countBadge.textContent = motoristas.length;

    let rows = motoristas.map(m => {
        let isCnhVencida = new Date(m.cnhValidade) < sysDate;
        let cnhColor = isCnhVencida ? '#FF3131' : '#aaa';
        let grColor = m.statusGR === 'LIBERADO' ? '#39FF14' : (m.statusGR === 'BLOQUEADO' ? '#FF3131' : '#FF8200');
        return `
        <tr style="border-bottom:1px solid #333;">
            <td style="padding:10px;">${m.cpf}</td>
            <td>
                <strong style="color:var(--eletra-aqua);">${m.nome}</strong><br>
                <span style="font-size:0.7rem; color:#888;">${m.telefone || '-'}</span>
            </td>
            <td>
                CNH: ${m.cnh} (Cat: <strong>${m.cnhCategoria}</strong>)<br>
                <span style="font-size:0.7rem; color:${cnhColor}; font-weight:bold;">Validade: ${m.cnhValidade}</span>
            </td>
            <td>
                <span style="font-size:0.7rem; font-weight:bold; color:${grColor}; border:1px solid ${grColor}; padding:2px 5px; border-radius:3px;">${m.statusGR || 'PENDENTE'}</span>
                <br><span style="font-size:0.65rem; color:#888;">${m.transportadora || 'Spot / Autônomo'}</span>
            </td>
            <td style="text-align:right;">
                <button class="mark-btn btn-edit-mot" data-id="${m.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 10px; margin-right:5px;" title="Editar"><i class="fa-solid fa-pencil"></i></button>
                ${!isB2B ? `<button class="mark-btn btn-del-mot" data-id="${m.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 10px;" title="Excluir"><i class="fa-solid fa-trash"></i></button>` : ''}
            </td>
        </tr>
    `}).join('');
    if (motoristas.length === 0) rows = `<tr><td colspan="5" style="text-align:center; padding:15px; font-style:italic;">Nenhum motorista cadastrado.</td></tr>`;
    
    const tbody = clone.getElementById('tbody-motoristas');
    if (tbody) tbody.innerHTML = rows;

    let htmlTransp = '';
    if (isB2B) {
        htmlTransp = `
            <div class="form-row-col">
                <label style="color:var(--eletra-orange);">Transportadora Vinculada (Sua Empresa)*</label>
                <input type="text" value="${CURRENT_USER.name}" readonly style="background:#111; color:var(--eletra-orange); border-color:var(--eletra-orange); font-weight:bold; cursor:not-allowed;">
                <input type="hidden" id="m-transportadora" value="${CURRENT_USER.name}">
            </div>
        `;
    } else {
        htmlTransp = `
            <div class="form-row-col">
                <label>Transportadora Padrão (Opcional)</label>
                <select id="m-transportadora">
                    <option value="" data-cnpj="">-- Spot / Agregado Autônomo --</option>
                    ${transpOptions}
                </select>
            </div>
        `;
    }
    
    const transpContainer = clone.getElementById('mot-transp-container');
    if (transpContainer) transpContainer.innerHTML = htmlTransp;
    
    const valCnh = clone.getElementById('m-cnh-validade');
    if (valCnh) valCnh.value = SYSTEM_DATE_STR;

    const mainContainer = clone.getElementById('motorista-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                const targetId = tabBtn.getAttribute('data-target');
                if (targetId) {
                    const propsContainer = tabBtn.closest('.props-container');
                    propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                    const target = document.getElementById(targetId);
                    if(target) target.classList.add('active');
                    tabBtn.classList.add('active');
                }
                return;
            }
            
            if (e.target.closest('#btn-save-mot')) {
                window.handleSaveMotorista();
                return;
            }
            
            if (e.target.closest('#btn-cancel-mot')) {
                window.renderMotorista(document.getElementById('workspace'));
                return;
            }
            
            const btnEdit = e.target.closest('.btn-edit-mot');
            if (btnEdit) {
                window.handleEditMotorista(btnEdit.getAttribute('data-id'));
                return;
            }
            
            const btnDel = e.target.closest('.btn-del-mot');
            if (btnDel) {
                window.handleDeleteMotorista(btnDel.getAttribute('data-id'));
                return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'm-cpf') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'm-cnh-validade') {
                window.validateCNH();
            }
        });
    }

    container.appendChild(clone);
    window.validateCNH();
}
function validateCNH() {
    const validadeEl = document.getElementById('m-cnh-validade');
    const statusCard = document.getElementById('mot-status-card');
    if (!validadeEl || !statusCard) return;
    const sysDate = new Date(SYSTEM_DATE_STR);
    const validade = new Date(validadeEl.value);

    if (validade < sysDate) {
        validadeEl.classList.add('input-error');
        statusCard.style.display = 'block';
        statusCard.innerText = "ATENÇÃO: CNH VENCIDA"; 
        statusCard.className = "status-neon inactive";
    } else {
        validadeEl.classList.remove('input-error');
        if (statusCard.innerText.includes("EDIÇÃO")) {
            statusCard.style.display = 'block';
            statusCard.className = "status-neon active";
        } else {
            statusCard.style.display = 'none';
        }
    }
}
async function handleSaveMotorista() {
    const isB2B = CURRENT_USER.role === 'TERCEIRO';
    const idDoc = document.getElementById('m-id-doc').value;
    const cpf = document.getElementById('m-cpf').value.replace(/\D/g, '');
    const nome = document.getElementById('m-nome').value.trim();
    const cnh = document.getElementById('m-cnh').value.trim();
    const cnhCategoria = document.getElementById('m-cnh-categoria').value;
    const cnhValidade = document.getElementById('m-cnh-validade').value;
    if (!cpf || !nome || !cnh || !cnhCategoria || !cnhValidade) { 
        notify("CPF, Nome e dados da CNH são obrigatórios.", "error"); 
        return; 
    }
    if (new Date(cnhValidade) < new Date(SYSTEM_DATE_STR)) {
        notify("Atenção: A CNH informada está vencida!", "error");
    }
    // Identifica Vínculo CNPJ Baseado em quem salva
    let cnpjVinculado = null;
    let transportadoraNome = '';
    if (isB2B) {
        cnpjVinculado = CURRENT_USER.cnpjVinculado;
        transportadoraNome = CURRENT_USER.name;
    } else {
        const sel = document.getElementById('m-transportadora');
        transportadoraNome = sel.value;
        if (sel.selectedIndex > 0) {
            cnpjVinculado = sel.options[sel.selectedIndex].getAttribute('data-cnpj');
        }
    }
    const payload = {
        cpf: cpf,
        nome: nome,
        rg: document.getElementById('m-rg').value.trim(),
        nascimento: document.getElementById('m-nascimento').value,
        telefone: document.getElementById('m-telefone').value.trim(),
        cnh: cnh,
        cnhCategoria: cnhCategoria,
        cnhValidade: cnhValidade,
        statusGR: document.getElementById('m-status-gr').value,
        transportadora: transportadoraNome,
        cnpjVinculado: cnpjVinculado, // Vínculo para permissão B2B
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    }
    if (idDoc) {
        if (!confirm(`Atualizar o motorista ${nome}?`)) return;
        const res = await StorageManager.updateMotorista(idDoc, payload);
        if (res.success) { notify("Motorista atualizado!"); renderMotorista(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    } else {
        if (!confirm(`Cadastrar o motorista ${nome}?`)) return;
        const res = await StorageManager.saveMotorista(payload);
        if (res.success) { notify("Motorista cadastrado!"); renderMotorista(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    }
}
async function handleEditMotorista(id) {
    const m = await StorageManager.getMotoristaById(id);
    if (!m) return;
    document.getElementById('m-id-doc').value = m.id_doc;
    document.getElementById('m-cpf').value = m.cpf;
    document.getElementById('m-nome').value = m.nome;
    document.getElementById('m-rg').value = m.rg || '';
    document.getElementById('m-nascimento').value = m.nascimento || '';
    document.getElementById('m-telefone').value = m.telefone || '';
    document.getElementById('m-cnh').value = m.cnh;
    document.getElementById('m-cnh-categoria').value = m.cnhCategoria;
    document.getElementById('m-cnh-validade').value = m.cnhValidade;
    document.getElementById('m-status-gr').value = m.statusGR || 'PENDENTE'; 
    if (CURRENT_USER.role !== 'TERCEIRO') {
        document.getElementById('m-transportadora').value = m.transportadora || '';
    }
    document.getElementById('mot-status-card').style.display = 'block';
    document.getElementById('mot-status-card').innerText = "EM EDIÇÃO";
    document.getElementById('mot-status-card').className = "status-neon active";
    document.getElementById('btn-save-mot').innerText = "ATUALIZAR DADOS";
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('mot-geral').classList.add('active');
    document.getElementById('tab-mot-geral').classList.add('active');
    window.validateCNH();
    notify(`Editando ${m.nome}`, "info");
}
async function handleDeleteMotorista(id) {
    if(!confirm("Tem certeza que deseja apagar este motorista da base?")) return;
    await StorageManager.deleteMotorista(id);
    notify("Motorista apagado com sucesso.");
    renderMotorista(document.getElementById('workspace'));
}
/* =========================================
   MÓDULO: CRUD PRODUTOS
   ========================================= */
async function renderProduto(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`;
        return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> A carregar catálogo otimizado...</div>';
    let produtos = [];
    try {
        const snap = await db.collection('produtos').get();
        produtos = snap.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
    } catch(e) {}
    // Salva tudo na memória do JavaScript (MUITO rápido para o Autocomplete)
    window.produtosCacheGlobal = produtos; 
    // O SEGREDO DA LEVEZA: Renderiza só os 50 primeiros para não travar o DOM do navegador
    let top50Rows = window.gerarLinhasProdutosHtml(produtos.slice(0, 50));
    
    const template = document.getElementById('tpl-produto');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-produto não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('prod-count-badge');
    if (countBadge) countBadge.textContent = `(${produtos.length})`;
    
    const tbody = clone.getElementById('tbody-produtos');
    if (tbody) tbody.innerHTML = top50Rows;
    
    const mainContainer = clone.getElementById('produto-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                if (tabBtn.id === 'btn-import-produtos-click') {
                    document.getElementById('file-import-produtos').click();
                } else {
                    const targetId = tabBtn.getAttribute('data-target');
                    if (targetId) {
                        const propsContainer = tabBtn.closest('.props-container');
                        propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                        propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                        const target = document.getElementById(targetId);
                        if(target) target.classList.add('active');
                        tabBtn.classList.add('active');
                    }
                }
                return;
            }

            const btnEdit = e.target.closest('.btn-edit-prod');
            if (btnEdit) {
                window.editarDimensoesProduto(btnEdit.getAttribute('data-id'));
                return;
            }

            const btnDel = e.target.closest('.btn-del-prod');
            if (btnDel) {
                window.deletarProduto(btnDel.getAttribute('data-id'));
                return;
            }

            const btnSave = e.target.closest('#btn-save-dimensoes');
            if (btnSave) {
                window.salvarDimensoesProduto();
                return;
            }

            const btnSelProd = e.target.closest('.btn-selecionar-prod');
            if (btnSelProd) {
                window.selecionarProdutoParaDimensoes(btnSelProd.getAttribute('data-id'));
                return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'dim-largura' || e.target.id === 'dim-altura' || e.target.id === 'dim-profundidade') {
                window.calcularCubagemCaixa();
            } else if (e.target.id === 'dim-busca-codigo') {
                window.buscarAutocompleteProduto('codigo', e.target.value);
            } else if (e.target.id === 'dim-busca-descricao') {
                window.buscarAutocompleteProduto('descricao', e.target.value);
            }
        });

        mainContainer.addEventListener('focusin', function(e) {
            if (e.target.id === 'dim-busca-codigo') {
                window.buscarAutocompleteProduto('codigo', e.target.value);
            } else if (e.target.id === 'dim-busca-descricao') {
                window.buscarAutocompleteProduto('descricao', e.target.value);
            }
        });

        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'filtro-catalogo-rapido') {
                window.filtrarCatalogoRapido(e.target.value);
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'file-import-produtos') {
                window.handleImportProdutos(e);
            }
        });
    }
    
    container.appendChild(clone);
}
window.calcularCubagemCaixa = function() {
    const w = parseFloat(document.getElementById('dim-largura').value) || 0;
    const h = parseFloat(document.getElementById('dim-altura').value) || 0;
    const l = parseFloat(document.getElementById('dim-profundidade').value) || 0;
    // Milímetros cúbicos para Metros Cúbicos (divide por 1 bilhão)
    const cubagem = (w * h * l) / 1000000000;
    document.getElementById('dim-cubagem').value = cubagem.toFixed(5);
}
window.editarDimensoesProduto = function(id_doc) {
    if (!window.produtosCacheGlobal) return;
    const p = window.produtosCacheGlobal.find(x => x.id_doc === id_doc);
    if (!p) return;
    document.getElementById('dim-prod-id').value = p.id_doc;
    const inputCod = document.getElementById('dim-busca-codigo');
    const inputDesc = document.getElementById('dim-busca-descricao');
    if (inputCod) inputCod.value = p.codigo;
    if (inputDesc) inputDesc.value = p.descricao;
    // Preenche as dimensões já vinculadas ao sistema
    document.getElementById('dim-tipo-caixa').value = p.tipoCaixa || '';
    document.getElementById('dim-peso').value = p.pesoBrutoKg || '';
    document.getElementById('dim-largura').value = p.larguraMm || '';
    document.getElementById('dim-altura').value = p.alturaMm || '';
    document.getElementById('dim-profundidade').value = p.profundidadeMm || '';
    document.getElementById('dim-cubagem').value = p.cubagem ? Number(p.cubagem).toFixed(5) : '';
    switchTab('prod-dimensoes');
}
window.salvarDimensoesProduto = async function() {
    const id = document.getElementById('dim-prod-id').value;
    if (!id) { notify("Nenhum produto selecionado. Volte ao Catálogo e clique no ícone da caixa.", "error"); return; }
    const peso = parseFloat(document.getElementById('dim-peso').value) || 0;
    const largura = parseInt(document.getElementById('dim-largura').value) || 0;
    const altura = parseInt(document.getElementById('dim-altura').value) || 0;
    const profundidade = parseInt(document.getElementById('dim-profundidade').value) || 0;
    const cubagem = parseFloat(document.getElementById('dim-cubagem').value) || 0;
    const tipoCaixa = document.getElementById('dim-tipo-caixa').value.trim();
    if (peso === 0 || largura === 0 || altura === 0 || profundidade === 0 || !tipoCaixa) {
        notify("O Nome da Caixa, o Peso e as 3 Dimensões são obrigatórios.", "error"); return;
    }
    try {
        await db.collection('produtos').doc(id).update({
            tipoCaixa: tipoCaixa,
            pesoBrutoKg: peso,
            larguraMm: largura,
            alturaMm: altura,
            profundidadeMm: profundidade,
            cubagem: cubagem
        });
        notify("SKU vinculado à embalagem com sucesso!", "success");
        renderProduto(document.getElementById('workspace')); // Atualiza o painel para refletir os novos dados
    } catch(e) { notify("Erro ao atualizar dados logísticos.", "error"); }
}
// Filtro da Aba de Catálogo
window.filtrarCatalogoRapido = function(termo) {
    const tbody = document.getElementById('tbody-produtos');
    if (!tbody || !window.produtosCacheGlobal) return;
    if (!termo || termo.length < 2) {
        tbody.innerHTML = window.gerarLinhasProdutosHtml(window.produtosCacheGlobal.slice(0, 50));
        return;
    }
    const t = termo.toLowerCase();
    const filtrados = window.produtosCacheGlobal.filter(p => 
        String(p.codigo).toLowerCase().includes(t) || 
        String(p.descricao).toLowerCase().includes(t)
    ).slice(0, 50);
    tbody.innerHTML = window.gerarLinhasProdutosHtml(filtrados);
}
// Lógica Visual do Autocompletar na Aba de Logística
window.buscarAutocompleteProduto = function(campo, valor) {
    const lista = document.getElementById(`autocomplete-lista-${campo}`);
    if (!valor || valor.length < 2) {
        lista.style.display = 'none';
        return;
    }
    const t = valor.toLowerCase();
    const filtrados = window.produtosCacheGlobal.filter(p => {
        if (campo === 'codigo') return String(p.codigo).toLowerCase().includes(t);
        if (campo === 'descricao') return String(p.descricao).toLowerCase().includes(t);
        return false;
    }).slice(0, 20); // Traz as top 20 opções
    if (filtrados.length === 0) {
        lista.innerHTML = '<div style="padding:10px; color:#888;">Nenhum produto encontrado.</div>';
    } else {
        lista.innerHTML = filtrados.map(p => `
            <div class="btn-selecionar-prod" data-id="${p.id_doc}" style="padding:10px; border-bottom:1px solid #333; cursor:pointer; color:white;" 
                 onmouseover="this.style.background='#333'" onmouseout="this.style.background='transparent'">
                 onclick="selecionarProdutoParaDimensoes('${p.id_doc}')">
            <div class="btn-selecionar-prod" data-id="${p.id_doc}" style="padding:10px; border-bottom:1px solid #333; cursor:pointer; color:white;" 
                 onmouseover="this.style.background='#333'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${p.codigo}</strong> - ${p.descricao}
            </div>
        `).join('');
    }
    lista.style.display = 'block';
}
// Ação ao selecionar um item no Autocompletar
window.selecionarProdutoParaDimensoes = function(id_doc) {
    document.getElementById('autocomplete-lista-codigo').style.display = 'none';
    document.getElementById('autocomplete-lista-descricao').style.display = 'none';
    window.editarDimensoesProduto(id_doc);
}
// Fecha o Autocomplete se o usuário clicar fora do menu
document.addEventListener('click', function(e) {
    const l1 = document.getElementById('autocomplete-lista-codigo');
    const l2 = document.getElementById('autocomplete-lista-descricao');
    if(l1 && !e.target.closest('#dim-busca-codigo') && !e.target.closest('#autocomplete-lista-codigo')) l1.style.display = 'none';
    if(l2 && !e.target.closest('#dim-busca-descricao') && !e.target.closest('#autocomplete-lista-descricao')) l2.style.display = 'none';
})
window.handleImportProdutos = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    notify("Lendo arquivo TXT de produtos... Aguarde.", "info");
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            // Remove possíveis caracteres invisíveis do início do arquivo (BOM)
            let text = e.target.result.replace(/^\uFEFF/, '').replace(/\0/g, '');
            // Quebra por linhas (suporta padrão Windows ou Unix)
            let lines = text.split(/\r?\n/);
            // Define o separador exato do seu TXT
            const separator = '_||_';
            let headerIndex = -1;
            let headers = [];
            // Identificação do cabeçalho
            for (let i = 0; i < Math.min(5, lines.length); i++) {
                if (!lines[i].trim()) continue;
                let cols = lines[i].split(separator).map(c => c.trim().toUpperCase());
                if (cols.includes('CODIGO') || cols.includes('CÓDIGO')) {
                    headerIndex = i;
                    headers = cols;
                    break;
                }
            }
            if (headerIndex === -1) {
                notify("Erro: Cabeçalho 'Codigo' não encontrado no arquivo TXT.", "error");
                return;
            }
            // Mapeamento dinâmico das colunas
            const idx = {
                grupo: headers.indexOf('GRUPO'),
                codigo: headers.findIndex(h => h === 'CODIGO' || h === 'CÓDIGO'),
                descricao: headers.findIndex(h => h.includes('DESCRICAO') || h.includes('DESCRIÇÃO')),
                tipo: headers.indexOf('TIPO'),
                unidade: headers.indexOf('UNIDADE'),
                ncm: headers.findIndex(h => h.includes('IPI/NCM') || h.includes('NCM'))
            };
            const produtos = [];
            const timestamp = new Date().toISOString();
            // Lendo as linhas de dados (Abaixo do cabeçalho)
            for (let i = headerIndex + 1; i < lines.length; i++) {
                if (!lines[i].trim()) continue; // Pula linhas totalmente vazias
                let cols = lines[i].split(separator).map(c => c.trim());
                // Proteção: ignora a linha se a coluna Código estiver vazia ou não existir
                if (cols.length < 2 || idx.codigo === -1 || !cols[idx.codigo]) continue;
                produtos.push({
                    grupo: idx.grupo > -1 ? cols[idx.grupo] : '',
                    codigo: cols[idx.codigo],
                    descricao: idx.descricao > -1 ? cols[idx.descricao] : '',
                    tipo: idx.tipo > -1 ? cols[idx.tipo] : '',
                    categoria: idx.tipo > -1 ? cols[idx.tipo] : '', 
                    unidade: idx.unidade > -1 ? cols[idx.unidade] : '',
                    ncm: idx.ncm > -1 ? cols[idx.ncm] : '',
                    user: (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? CURRENT_USER.name : 'Sistema',
                    timestamp: timestamp
                });
            }

            if (produtos.length === 0) {
                notify("Nenhum produto válido encontrado no arquivo TXT.", "warning");
                return;
            }

            if (!confirm(`Análise do arquivo TXT concluída!\nForam identificados ${produtos.length} produtos.\n\nDeseja atualizar o catálogo no EletraLog?`)) {
                event.target.value = '';
                return;
            }

            const workspace = document.getElementById('workspace');
            if (workspace) {
                workspace.innerHTML = `<div style="color:white; padding:20px; text-align:center;"><i class="fas fa-spinner fa-spin fa-2x"></i><br><br>Salvando ${produtos.length} produtos em lotes...</div>`;
            }
            // Chamada ao seu gerenciador Firebase
            await StorageManager.saveProdutosBatch(produtos);

            notify(`Sucesso! ${produtos.length} produtos gravados.`, "success");
            
            if (typeof window.renderHome === 'function') {
                window.renderHome();
            }
        } catch (err) {
            console.error("Erro no processamento do arquivo TXT:", err);
            notify("Falha ao processar o arquivo. Verifique o console.", "error");
        }
    };
    // Leitura em ISO-8859-1 para preservar os acentos gerados pelo ERP na máquina Windows
    reader.readAsText(file, 'ISO-8859-1');
    // Reseta o input para permitir upload futuro do mesmo arquivo
    event.target.value = '';
}

/* =========================================
   MÓDULO: FORNECEDOR (ENRIQUECIMENTO LOGÍSTICO E GEO)
   ========================================= */

// Função GESTORA DE PONTOS: Sincroniza Cliente/Fornecedor automaticamente com a Base de Itinerários
window.sincronizarItinerarioBase = async function(id_origem, tipo, dados) {
    if (!dados.lat || !dados.lng) return; // Só envia para Itinerários se tiver Geolocalização
    const idItinerario = `ITI_${tipo}_${id_origem}`;
    const payload = {
        rotaId: idItinerario,
        entidadeVinculada: dados.razao,
        vinculoRaw: dados.documento || dados.cnpj,
        nomePonto: dados.fantasia || dados.apelido || dados.razao,
        isArmazem: false,
        cep: dados.cep,
        endereco: `${dados.rua}, ${dados.numero || 'S/N'} - ${dados.bairro}`,
        enderecoCompleto: `${dados.rua}, ${dados.numero || 'S/N'} - ${dados.bairro}, ${dados.cidade} / ${dados.uf}`,
        rua: dados.rua,
        numero: dados.numero || 'S/N',
        bairro: dados.bairro,
        cidadeUF: `${dados.cidade} / ${dados.uf}`,
        lat: parseFloat(dados.lat),
        lng: parseFloat(dados.lng),
        latitude: parseFloat(dados.lat),
        longitude: parseFloat(dados.lng),
        cadastradoPor: CURRENT_USER ? CURRENT_USER.name : 'Sistema Sync',
        timestamp: new Date().toISOString()
    };
    await db.collection('itinerarios').doc(idItinerario).set(payload, { merge: true });
}
// Linhas da Tabela de Fornecedores com Botão de GEO
window.gerarLinhasFornecedoresHtml = function(lista) {
    if (!lista || lista.length === 0) return `<tr><td colspan="5" style="text-align:center; padding:15px; font-style:italic;">Nenhum fornecedor encontrado.</td></tr>`;
    return lista.map(f => {
        let nomePrincipal = (f.contatos && f.contatos.length > 0) ? f.contatos[0].nome : (f.contatoNome || '-');
        let telPrincipal = (f.contatos && f.contatos.length > 0) ? f.contatos[0].tel : (f.contatoTel || '-');
        let geoAction = (f.lat && f.lng) 
            ? `<span style="font-size:0.65rem; color:#39FF14; background:rgba(57,255,20,0.05); border:1px solid #39FF14; padding:4px 8px; border-radius:3px; font-weight:bold;"><i class="fa-solid fa-check-circle"></i> GEO OK</span>`
            : `<button class="mark-btn btn-geo-forn" data-id="${f.id_doc}" style="border-color:#FF8200; color:#FF8200; font-size:0.65rem; padding:4px 8px; font-weight:bold; box-shadow: 0 0 8px rgba(255,130,0,0.2);" title="Validar Coordenadas"><i class="fa-solid fa-location-dot"></i> PENDENTE GEO</button>`;
        return `
        <tr style="border-bottom:1px solid #333; font-size: 0.85rem;">
            <td style="padding:10px;">${f.cnpj}</td>
            <td>
                <strong style="color:var(--eletra-aqua);">${f.razao}</strong><br>
                <span style="font-size:0.7rem; color:#888;">Cod: ${f.codigoProtheus || '-'} | Loja: ${f.lojaProtheus || '-'}</span>
            </td>
            <td><span style="font-size:0.75rem; color:#bbb;">${f.rua}, ${f.numero || 'S/N'}<br>${f.cidade || '-'} / ${f.uf || '-'}</span></td>
            <td><span style="font-size:0.75rem;">${nomePrincipal}<br>${telPrincipal}</span></td>
            <td style="text-align:right; white-space:nowrap;">
                ${geoAction}
                <button class="mark-btn btn-edit-forn" data-id="${f.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; margin-left:5px;" title="Editar"><i class="fa-solid fa-pencil"></i></button>
                <button class="mark-btn btn-del-forn" data-id="${f.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px;" title="Excluir"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
        `;
    }).join('');
}
window.filtrarFornecedoresRapido = function(termo) {
    const tbody = document.getElementById('tbody-fornecedores');
    if (!tbody || !window.fornecedoresCacheGlobal) return;
    if (!termo || termo.length < 2) {
        tbody.innerHTML = window.gerarLinhasFornecedoresHtml(window.fornecedoresCacheGlobal.slice(0, 50));
        return;
    }
    const t = termo.toLowerCase();
    const filtrados = window.fornecedoresCacheGlobal.filter(f => 
        (f.razao && f.razao.toLowerCase().includes(t)) || 
        (f.cnpj && f.cnpj.includes(t)) ||
        (f.codigoProtheus && f.codigoProtheus.toLowerCase().includes(t))
    ).slice(0, 50);
    tbody.innerHTML = window.gerarLinhasFornecedoresHtml(filtrados);
}
async function renderFornecedor(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`;
        return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando base otimizada de fornecedores...</div>';
    const fornecedores = await StorageManager.getFornecedores();
    window.fornecedoresCacheGlobal = fornecedores;
    let top50Rows = window.gerarLinhasFornecedoresHtml(fornecedores.slice(0, 50));
    
    const template = document.getElementById('tpl-fornecedor');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-fornecedor não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('forn-count-badge');
    if (countBadge) countBadge.textContent = `(${fornecedores.length})`;
    
    const tbody = clone.getElementById('tbody-fornecedores');
    if (tbody) tbody.innerHTML = top50Rows;
    
    const mainContainer = clone.getElementById('fornecedor-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                if (tabBtn.id === 'btn-import-fornecedores-click') {
                    document.getElementById('file-import-fornecedores').click();
                } else {
                    const targetId = tabBtn.getAttribute('data-target');
                    if (targetId) {
                        const propsContainer = tabBtn.closest('.props-container');
                        propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                        propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                        const target = document.getElementById(targetId);
                        if(target) target.classList.add('active');
                        tabBtn.classList.add('active');
                    }
                }
                return;
            }
            
            if (e.target.closest('#btn-limpar-ficha-forn') || e.target.closest('#btn-cancel-forn')) {
                window.limparFormularioFornecedor();
                return;
            }
            
            if (e.target.closest('#btn-add-contato-forn')) {
                window.adicionarLinhaContatoFornecedor();
                return;
            }
            
            const veicBtn = e.target.closest('.veic-btn');
            if (veicBtn) {
                veicBtn.classList.toggle('selected');
                return;
            }
            
            if (e.target.closest('#btn-save-forn')) {
                window.handleSaveFornecedor();
                return;
            }
            
            if (e.target.closest('#btn-geo-lote-forn')) {
                window.validarGeolocalizacaoPendentesFornecedorLote();
                return;
            }
            
            const btnGeo = e.target.closest('.btn-geo-forn');
            if (btnGeo) {
                window.validarGeolocalizacaoFornecedor(btnGeo.getAttribute('data-id'));
                return;
            }
            
            const btnEdit = e.target.closest('.btn-edit-forn');
            if (btnEdit) {
                window.handleEditFornecedor(btnEdit.getAttribute('data-id'));
                return;
            }
            
            const btnDel = e.target.closest('.btn-del-forn');
            if (btnDel) {
                window.handleDeleteFornecedor(btnDel.getAttribute('data-id'));
                return;
            }
            
            const btnDelContato = e.target.closest('.btn-del-contato-forn');
            if (btnDelContato) {
                btnDelContato.closest('.contato-row').remove();
                return;
            }
            
            const btnSelForn = e.target.closest('.btn-selecionar-forn');
            if (btnSelForn) {
                window.selecionarFornecedorEdicao(btnSelForn.getAttribute('data-id'));
                return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'f-cnpj') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
                if (typeof window.autoFillCodigoLoja === 'function') window.autoFillCodigoLoja(e.target);
            }
        });

        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'forn-busca-edicao') {
                window.buscarFornecedorEdicao(e.target.value);
            } else if (e.target.id === 'filtro-fornecedor-rapido') {
                window.filtrarFornecedoresRapido(e.target.value);
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'file-import-fornecedores') {
                window.processarCSVProtheusFromFile(e);
            }
        });
    }
    
    container.appendChild(clone);
    window.adicionarLinhaContatoFornecedor(); 
}
window.adicionarLinhaContatoFornecedor = function(nome = '', tel = '', email = '') {
    const container = document.getElementById('f-contatos-container');
    const row = document.createElement('div');
    row.className = 'contato-row';
    row.style.display = 'grid';
    row.style.gridTemplateColumns = '1.5fr 1fr 1.5fr 40px';
    row.style.gap = '10px';
    row.style.marginBottom = '10px';
    row.style.alignItems = 'end';
    row.innerHTML = `
        <div class="form-row-col"><label>Nome Contato</label><input type="text" class="f-ct-nome" placeholder="Ex: João da Silva" value="${nome}"></div>
        <div class="form-row-col"><label>Telefone / Whats</label><input type="text" class="f-ct-tel" placeholder="(11) 90000-0000" value="${tel}"></div>
        <div class="form-row-col"><label>E-mail</label><input type="email" class="f-ct-email" placeholder="email@empresa.com" value="${email}"></div>
        <div class="form-row-col"><button class="mark-btn btn-del-contato-forn" style="border-color:#FF3131; color:#FF3131; height:34px; width:100%;" title="Remover Contato"><i class="fa-solid fa-trash"></i></button></div>
    `;
    container.appendChild(row);
}
window.limparFormularioFornecedor = function() {
    document.getElementById('f-id-doc').value = '';
    document.querySelectorAll('#forn-geral input').forEach(inp => { if(inp.id !== 'forn-busca-edicao') inp.value = ''; });
    document.getElementById('f-contatos-container').innerHTML = '';
    window.adicionarLinhaContatoFornecedor(); 
    document.getElementById('btn-save-forn').innerText = "SALVAR FICHA DO FORNECEDOR";
    document.querySelectorAll('#f-veic-group .veic-btn').forEach(btn => btn.classList.remove('selected'));
}
window.buscarFornecedorEdicao = function(termo) {
    const lista = document.getElementById('forn-resultado-busca');
    if (!termo || termo.length < 3) { lista.style.display = 'none'; return; }
    const t = termo.toLowerCase();
    const filtrados = window.fornecedoresCacheGlobal.filter(f => 
        (f.razao && f.razao.toLowerCase().includes(t)) || 
        (f.cnpj && f.cnpj.includes(t))
    ).slice(0, 15);
    if (filtrados.length > 0) {
        lista.innerHTML = filtrados.map(f => `
            <div class="btn-selecionar-forn" data-id="${f.id_doc}" style="padding:12px 15px; border-bottom:1px solid #333; cursor:pointer;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${f.cnpj}</strong> - <span style="color:#fff;">${f.razao}</span>
            </div>
        `).join('');
    } else {
        lista.innerHTML = '<div style="padding:15px; color:#888; text-align:center;">Nenhum fornecedor encontrado.</div>';
    }
    lista.style.display = 'block';
}
window.selecionarFornecedorEdicao = function(id) {
    document.getElementById('forn-resultado-busca').style.display = 'none';
    document.getElementById('forn-busca-edicao').value = '';
    handleEditFornecedor(id);
}
// Função que quebra o CNPJ em Código (8) e Loja (6)
function autoFillCodigoLoja(input) {
    let val = input.value.replace(/\D/g, '');
    if (val.length >= 14) {
        document.getElementById('f-codigo').value = val.substring(0, 8);
        document.getElementById('f-loja').value = val.substring(8, 14);
    } else {
        document.getElementById('f-codigo').value = '';
        document.getElementById('f-loja').value = '';
    }
}
// Busca CEP Inteligente
async function buscaCepFornecedor() {
    let cep = document.getElementById('f-cep').value.replace(/\D/g, '');
    if (cep.length === 8) {
        try {
            let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
            let data = await response.json();
            if (!data.erro) {
                document.getElementById('f-rua').value = data.logradouro;
                document.getElementById('f-bairro').value = data.bairro;
                document.getElementById('f-cidade').value = data.localidade;
                document.getElementById('f-uf').value = data.uf;
                document.getElementById('f-num').focus();
                atualizarEnderecoCompletoFornecedor();
            } else { notify("CEP não encontrado.", "error"); }
        } catch(e) { console.error(e); }
    }
}
function atualizarEnderecoCompletoFornecedor() {
    let rua = document.getElementById('f-rua').value.trim();
    let num = document.getElementById('f-num').value.trim() || 'S/N';
    let bairro = document.getElementById('f-bairro').value.trim();
    let cid = document.getElementById('f-cidade').value.trim();
    let uf = document.getElementById('f-uf').value.trim();
    document.getElementById('f-end-completo').value = `${rua}, ${num} - ${bairro}, ${cid}/${uf}`;
}
window.processarCSVProtheusFromFile = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (typeof notify === 'function') notify("Analisando planilha de Fornecedores... Aguarde.", "info");

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            
            // Extrai cabeçalho (primeira linha) do Excel
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
            if (jsonData.length === 0) {
                if (typeof notify === 'function') notify("A planilha está vazia.", "error");
                return;
            }

            // Validação de Colunas (Template rigoroso)
            const colunasArquivo = Object.keys(jsonData[0]).map(k => k.trim());
            const templateRequerido = ["CNPJ/CPF", "Codigo", "Loja", "Razao Social", "Nome Fantasia", "Endereco", "Bairro", "Estado", "email"];
            
            const missing = templateRequerido.filter(col => !colunasArquivo.includes(col));
            if (missing.length > 0) {
                if (typeof notify === 'function') notify("Planilha inválida! Faltam as colunas obrigatórias: " + missing.join(', '), "error");
                return;
            }

            const timestamp = new Date().toISOString();
            const novosFornecedores = [];
            
            // Set de CNPJs já existentes na base para evitar substituição/perda de geo e itinerários
            const cnpjExistentes = new Set((window.fornecedoresCacheGlobal || []).map(f => f.cnpj));

            jsonData.forEach(row => {
                let rawCnpj = String(row["CNPJ/CPF"] || "").replace(/\D/g, '');
                if (rawCnpj.length !== 11 && rawCnpj.length !== 14) return; // Documento inválido

                // Lógica fundamental: Não duplicar e NÃO substituir existentes
                if (cnpjExistentes.has(rawCnpj)) return;

                let rua = String(row["Endereco"] || "").trim();
                let bairro = String(row["Bairro"] || "").trim();
                let uf = String(row["Estado"] || "").trim().toUpperCase();

                novosFornecedores.push({
                    cnpj: rawCnpj,
                    codigoProtheus: String(row["Codigo"] || "").trim(),
                    lojaProtheus: String(row["Loja"] || "").trim(),
                    razao: String(row["Razao Social"] || "NÃO INFORMADO").trim().toUpperCase(),
                    fantasia: String(row["Nome Fantasia"] || "").trim(),
                    enderecoCompleto: `${rua} - ${bairro}, ${uf}`.replace(/^[,\- ]+|[,\- ]+$/g, '').trim(),
                    rua: rua,
                    bairro: bairro,
                    uf: uf,
                    contatoEmail: String(row["email"] || "").trim(),
                    categoria: 'Geral',
                    // Campos padrão limpos para a IU não quebrar e para aguardarem enriquecimento
                    cep: '', numero: '', cidade: '', contatoNome: '', contatoTel: '', lat: '', lng: '', mapLink: '',
                    user: typeof CURRENT_USER !== 'undefined' && CURRENT_USER ? CURRENT_USER.name : 'Sistema',
                    timestamp: timestamp
                });
                
                // Adiciona na memória local para evitar duplicatas dentro da própria planilha importada
                cnpjExistentes.add(rawCnpj);
            });

            if (novosFornecedores.length === 0) {
                if (typeof notify === 'function') notify("Nenhum fornecedor novo encontrado. Todos já constam na base e foram preservados.", "info");
                return;
            }

            if (!confirm(`Validação concluída com sucesso!\nForam identificados ${novosFornecedores.length} NOVOS fornecedores.\n\nOs já existentes foram ignorados para proteger o Vínculo com Itinerários e Coordenadas GPS.\n\nDeseja importar os novos para o banco de dados?`)) return;
            
            const workspace = document.getElementById('workspace');
            if (workspace) workspace.innerHTML = `<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Salvando novos fornecedores...</div>`;
            
            const res = await StorageManager.saveFornecedoresBatch(novosFornecedores);
            if (res.success) {
                if (typeof notify === 'function') notify(`Sucesso! ${res.count} novos fornecedores inseridos na base.`, "success");
                if (typeof renderFornecedor === 'function') renderFornecedor(document.getElementById('workspace'));
            } else {
                if (typeof notify === 'function') notify(res.msg, "error");
            }

        } catch (error) {
            console.error("Erro na importação de fornecedores:", error);
            if (typeof notify === 'function') notify("Falha ao ler o arquivo. Certifique-se de que é um Excel ou CSV válido.", "error");
        } finally {
            event.target.value = ''; // Libera o input para upload do mesmo arquivo se necessário
        }
    };
    reader.readAsArrayBuffer(file);
}
/* --- REGRAS DE SALVAMENTO E GEO DO FORNECEDOR --- */
async function handleEditFornecedor(id) {
    const f = await StorageManager.getFornecedorById(id);
    if (!f) return;
    document.getElementById('f-id-doc').value = f.id_doc || '';
    const docInput = document.getElementById('f-cnpj');
    docInput.value = f.cnpj || '';
    if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(docInput);
    document.getElementById('f-codigo').value = f.codigoProtheus || '';
    document.getElementById('f-loja').value = f.lojaProtheus || '';
    document.getElementById('f-razao').value = f.razao || '';
    document.getElementById('f-fantasia').value = f.fantasia || '';
    document.getElementById('f-cep').value = f.cep || '';
    document.getElementById('f-rua').value = f.rua || '';
    document.getElementById('f-num').value = f.numero || '';
    document.getElementById('f-bairro').value = f.bairro || '';
    document.getElementById('f-cidade').value = f.cidade || '';
    document.getElementById('f-uf').value = f.uf || '';
    document.getElementById('f-contatos-container').innerHTML = ''; 
    if (f.contatos && f.contatos.length > 0) {
        f.contatos.forEach(ct => window.adicionarLinhaContatoFornecedor(ct.nome, ct.tel, ct.email));
    } else {
        window.adicionarLinhaContatoFornecedor(f.contatoNome || '', f.contatoTel || '', f.contatoEmail || '');
    }
    document.getElementById('f-horario').value = f.horarioRecebimento || '';
    document.getElementById('f-metodo-agendamento').value = f.metodoAgendamento || '';
    document.getElementById('f-sobreposicao').value = f.sobreposicao || 'SIM';
    document.getElementById('f-palete').value = f.palete || '';
    document.getElementById('f-obs-logistica').value = f.obsLogistica || '';
    document.querySelectorAll('#f-veic-group .veic-btn').forEach(btn => {
        if (f.veiculosPermitidos && f.veiculosPermitidos.includes(btn.innerText)) { btn.classList.add('selected'); } 
        else { btn.classList.remove('selected'); }
    });

    document.getElementById('btn-save-forn').innerText = "ATUALIZAR FICHA DO FORNECEDOR";
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('forn-geral').classList.add('active');
    document.getElementById('tab-forn-geral').classList.add('active');
    notify(`Ficha de ${f.razao} carregada.`, "info");
}
async function handleSaveFornecedor() {
    const idDoc = document.getElementById('f-id-doc').value;
    const cnpj = document.getElementById('f-cnpj').value.replace(/\D/g, '');
    const razao = document.getElementById('f-razao').value.trim();
    if (!cnpj || !razao) { notify("CNPJ e Razão Social são obrigatórios.", "error"); return; }
    const arrayContatos = [];
    document.querySelectorAll('#f-contatos-container .contato-row').forEach(row => {
        const n = row.querySelector('.f-ct-nome').value.trim();
        const t = row.querySelector('.f-ct-tel').value.trim();
        const e = row.querySelector('.f-ct-email').value.trim();
        if(n || t || e) arrayContatos.push({ nome: n, tel: t, email: e });
    });
    const veiculosAceitos = Array.from(document.querySelectorAll('#f-veic-group .veic-btn.selected')).map(btn => btn.innerText);
    const payload = {
        cnpj: cnpj,
        codigoProtheus: document.getElementById('f-codigo').value.trim() || (cnpj.length >= 14 ? cnpj.substring(0,8) : 'AVULSO'),
        lojaProtheus: document.getElementById('f-loja').value.trim() || (cnpj.length >= 14 ? cnpj.substring(8,14) : '01'),
        razao: razao.toUpperCase(),
        fantasia: document.getElementById('f-fantasia').value.trim(),
        cep: document.getElementById('f-cep').value.trim(),
        rua: document.getElementById('f-rua').value.trim(),
        numero: document.getElementById('f-num').value.trim(),
        bairro: document.getElementById('f-bairro').value.trim(),
        cidade: document.getElementById('f-cidade').value.trim(),
        uf: document.getElementById('f-uf').value.toUpperCase(),
        contatos: arrayContatos,
        horarioRecebimento: document.getElementById('f-horario').value.trim(),
        metodoAgendamento: document.getElementById('f-metodo-agendamento').value,
        sobreposicao: document.getElementById('f-sobreposicao').value,
        palete: document.getElementById('f-palete').value.trim(),
        veiculosPermitidos: veiculosAceitos,
        obsLogistica: document.getElementById('f-obs-logistica').value.trim(),
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };
    if (idDoc) {
        if (!confirm(`Atualizar ficha de ${razao}?`)) return;
        const res = await StorageManager.updateFornecedor(idDoc, payload);
        if (res.success) {
            notify("Ficha atualizada!");
            const fornBase = await StorageManager.getFornecedorById(idDoc);
            // Sincroniza com Itinerários
            if(fornBase.lat && fornBase.lng) window.sincronizarItinerarioBase(idDoc, 'FOR', fornBase);
            renderFornecedor(document.getElementById('workspace'));
        }
        else { notify(res.msg, "error"); }
    } else {
        if (!confirm(`Salvar o fornecedor manualmente fora do ERP?`)) return;
        const res = await StorageManager.saveFornecedor(payload);
        if (res.success) { notify("Fornecedor salvo!"); renderFornecedor(document.getElementById('workspace')); }
        else { notify(res.msg, "error"); }
    }
}
window.validarGeolocalizacaoFornecedor = async function(id_doc) {
    const f = await StorageManager.getFornecedorById(id_doc);
    if (!f) return;
    const enderecoStr = `${f.rua}, ${f.numero || 'S/N'} - ${f.bairro}, ${f.cidade} - ${f.uf}, ${f.cep}, Brasil`;
    if (!f.rua || !f.cidade) {
        if(confirm("Endereço incompleto. Apontar no mapa manualmente?")) window.redirecionarParaItinerariosManual(f, 'FOR');
        return;
    }
    notify("Iniciando varredura por satélite...", "info");
    try {
        const coords = await window.getLatLngFromAddress(enderecoStr);
        if (coords && coords.lat && coords.lng) {
            await StorageManager.updateFornecedor(id_doc, { lat: coords.lat, lng: coords.lng });
            // Sincroniza a captura direto para a base de itinerários
            f.lat = coords.lat; f.lng = coords.lng;
            window.sincronizarItinerarioBase(id_doc, 'FOR', f);
            notify("Aprovação Satélite: Coordenadas validadas!", "success");
            renderFornecedor(document.getElementById('workspace')); 
        } else {
            if(confirm("Geolocalização não encontrada. Apontar no mapa?")) window.redirecionarParaItinerariosManual(f, 'FOR');
        }
    } catch (e) {
        if(confirm("Falha na API. Apontar no mapa?")) window.redirecionarParaItinerariosManual(f, 'FOR');
    }
}
window.validarGeolocalizacaoPendentesFornecedorLote = async function() {
    if (!window.fornecedoresCacheGlobal) return;
    const pendentes = window.fornecedoresCacheGlobal.filter(f => !f.lat || !f.lng);
    if (pendentes.length === 0) { notify("Todos os fornecedores possuem geolocalização!", "success"); return; }
    if (!confirm(`Encontramos ${pendentes.length} pendentes. Iniciar validação via satélite?`)) return;
    notify(`Iniciando validação em lote de ${pendentes.length} endereços...`, "info");
    let validados = 0, falhas = 0;
    for (let i = 0; i < pendentes.length; i++) {
        const f = pendentes[i];
        if (!f.rua || !f.cidade) { falhas++; continue; }
        const enderecoStr = `${f.rua}, ${f.numero || 'S/N'} - ${f.bairro}, ${f.cidade} - ${f.uf}, ${f.cep}, Brasil`;
        const coords = await window.getLatLngFromAddress(enderecoStr);
        if (coords && coords.lat && coords.lng) {
            await StorageManager.updateFornecedor(f.id_doc, { lat: coords.lat, lng: coords.lng });
            f.lat = coords.lat; f.lng = coords.lng;
            window.sincronizarItinerarioBase(f.id_doc, 'FOR', f);
            validados++;
        } else { falhas++; }
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    notify(`Lote Concluído!\nValidados: ${validados}\nFalhas: ${falhas}`, validados > 0 ? "success" : "warning");
    renderFornecedor(document.getElementById('workspace')); 
}
// Adaptação da função que encaminha tanto Cliente quanto Fornecedor para o Mapa Manual
window.redirecionarParaItinerariosManual = function(entidade, tipo = 'CLI') {
    renderItinerarios(document.getElementById('workspace')).then(() => {
        document.querySelector(`input[name="iti-tipo-entidade"][value="${tipo}"]`).checked = true;
        document.getElementById('iti-busca-entidade').value = entidade.razao;
        document.getElementById('iti-vinculo-id').value = entidade.documento || entidade.cnpj;
        document.getElementById('iti-nome-ponto').value = entidade.fantasia || entidade.apelido || entidade.razao;
        document.getElementById('iti-cep-origem').value = entidade.cep || '';
        document.getElementById('iti-rua').value = entidade.rua || '';
        document.getElementById('iti-num').value = entidade.numero || '';
        document.getElementById('iti-bairro').value = entidade.bairro || '';
        if (entidade.cidade && entidade.uf) document.getElementById('iti-cid-origem').value = `${entidade.cidade} / ${entidade.uf}`;
        let hiddenJson = document.getElementById('iti-cliente-original-json');
        if(hiddenJson) hiddenJson.value = JSON.stringify(entidade);
        let hiddenNew = document.getElementById('iti-is-new-address');
        if(hiddenNew) hiddenNew.value = "false";
        notify("Ajuste as informações e valide a coordenada no mapa.", "info");
        if(entidade.cidade) window.validarGeolocalizacaoPonto();
    });
}
async function handleDeleteFornecedor(id) {
    if(!confirm("Atenção: Tem certeza que deseja apagar este fornecedor?")) return;
    await StorageManager.deleteFornecedor(id);
    notify("Fornecedor apagado com sucesso.");
    renderFornecedor(document.getElementById('workspace'));
}
/* =========================================
   MÓDULO CADASTROS: ITINERÁRIOS E GEOLOCALIZAÇÃO DE PONTOS LOGÍSTICOS
   ========================================= */
let mapPontoGeografico = null;
let markerPontoGeografico = null;

async function renderItinerarios(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`; return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando base de pontos geográficos...</div>';
    const pontos = await StorageManager.getItinerarios();
    const isGestor = ROLE_PERMISSIONS[CURRENT_USER.role].level >= 3;

    let rows = pontos.map(p => {
        const enderecoCompleto = p.enderecoCompleto || `${p.rua || ''}, ${p.numero || 'S/N'} - ${p.bairro || ''}`;
        return `
        <tr style="border-bottom:1px solid #333;">
            <td>${p.vinculoRaw ? window.formatarCnpjVisual(p.vinculoRaw) : '-'}</td>
            <td>${p.entidadeVinculada || '-'}</td>
            <td><strong style="color:var(--eletra-aqua);">${p.nomePonto || 'Ponto Logístico'}</strong>${p.isArmazem ? '<br><span style="font-size:0.6rem; background:var(--eletra-aqua); color:var(--bg-petroleo); padding:2px 4px; border-radius:3px;">HUB</span>' : ''}</td>
            <td>${enderecoCompleto}</td>
            <td>${p.cidadeUF || '-'}</td>
            <td>${p.cep || '-'}</td>
            ${isGestor ? `
            <td style="text-align:right;">
                    <button class="mark-btn btn-edit-iti" style="border-color:#00D4FF; color:#00D4FF; padding:4px 10px; margin-right:5px;" data-id="${p.id_doc}" title="Editar"><i class="fa-solid fa-pencil"></i></button>
                    <button class="mark-btn btn-del-iti" style="border-color:#FF3131; color:#FF3131; padding:4px 10px;" data-id="${p.id_doc}" title="Excluir"><i class="fa-solid fa-trash"></i></button>
            </td>` : ''}
        </tr>
    `}).join('');
    
    const template = document.getElementById('tpl-itinerario');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-itinerario não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('iti-count');
    if (countBadge) countBadge.textContent = pontos.length;
    
    const thAcoes = clone.getElementById('th-acoes-iti');
    if (thAcoes && isGestor) thAcoes.innerHTML = 'Ações';
    
    const tbody = clone.getElementById('tbody-itinerarios');
    if (tbody) tbody.innerHTML = rows;
    
    const mainContainer = clone.getElementById('itinerario-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                const targetId = tabBtn.getAttribute('data-target');
                if (targetId) {
                    const propsContainer = tabBtn.closest('.props-container');
                    propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                    const target = document.getElementById(targetId);
                    if(target) target.classList.add('active');
                    tabBtn.classList.add('active');
                }
                return;
            }

            if (e.target.closest('#btn-save-iti')) {
                window.salvarPontoGeografico();
                return;
            }

            if (e.target.closest('#btn-buscar-gps')) {
                window.validarGeolocalizacaoPonto(true);
                return;
            }

            if (e.target.closest('input[name="iti-tipo-entidade"]')) {
                window.limparBuscaEntidade();
                return;
            }

            const btnEdit = e.target.closest('.btn-edit-iti');
            if (btnEdit) {
                window.editarItinerario(btnEdit.getAttribute('data-id'));
                return;
            }

            const btnDel = e.target.closest('.btn-del-iti');
            if (btnDel) {
                window.excluirItinerario(btnDel.getAttribute('data-id'));
                return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'iti-cep-origem') {
                if (typeof window.applyCepMask === 'function') window.applyCepMask(e.target);
                window.buscaCepItinerarioMap('iti-cep-origem', 'iti-cid-origem');
            }
        });

        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'iti-busca-entidade') {
                window.buscarEntidadeDinamica(e.target.value);
            }
        });

        mainContainer.addEventListener('focusout', function(e) {
            if (e.target.id === 'iti-rua' || e.target.id === 'iti-num' || e.target.id === 'iti-bairro') {
                window.validarGeolocalizacaoPonto();
            }
        });
    }

    container.appendChild(clone);

    setTimeout(() => {
        const mapDiv = document.getElementById('mapa-geolocalizacao');
        if(!mapDiv) return;
        if(mapPontoGeografico) { mapPontoGeografico.remove(); mapPontoGeografico = null; }
        mapPontoGeografico = L.map('mapa-geolocalizacao').setView([-14.235, -51.925], 4);
        L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { attribution: '&copy; OpenStreetMap' }).addTo(mapPontoGeografico);
        mapPontoGeografico.on('click', function(e) {
            window.exibirNoMapa(e.latlng.lat, e.latlng.lng, true);
        });
    }, 400);
}
// Chamado no oninput do CEP para buscar a cidade e atualizar o campo de Cidade/UF
async function salvarItinerario() {
    const cep = document.getElementById('iti-cep-origem').value.replace(/\D/g, '');
    const cidade = document.getElementById('iti-cid-origem').value;
    if (!cep || !cidade || cidade.includes('Aguardando')) { notify("Insira um CEP de origem válido.", "error"); return; }

    const origem = {
        cep: document.getElementById('iti-cep-origem').value,
        cidadeUF: cidade
    };

    const rotaId = `origem_${cep}`;
    const payload = {
        rotaId: rotaId,
        origem: origem,
        destinos: [],
        distanciaKm: 0,
        leadTimeDias: 0,
        isOriginPoint: true,
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };

    await StorageManager.saveItinerario(payload);
    notify("Ponto de origem gravado com sucesso.");
    renderItinerarios(document.getElementById('workspace'));
}
// Chamado no onblur dos inputs de endereço e pelo botão de busca manual
window.validarGeolocalizacaoPonto = async function(isManual = false) {
    const rua = document.getElementById('iti-rua').value.trim();
    const num = document.getElementById('iti-num').value.trim() || 'S/N';
    const bairro = document.getElementById('iti-bairro').value.trim();
    const cidUF = document.getElementById('iti-cid-origem').value.trim();
    
    if (!rua || !bairro || !cidUF || cidUF.includes('Aguardando')) {
        // Se a busca não for manual, não notifica, apenas sai.
        if(isManual) notify("Preencha Logradouro, Bairro e Cidade para buscar a coordenada exata.", "warning");
        return;
    }
    
    if(isManual) notify("Buscando coordenadas por satélite...", "info");
    
    const cidadeStr = cidUF.replace(' / ', ', ');
    const queryCompleta = `${rua}, ${num}, ${bairro}, ${cidadeStr}, Brasil`;
    
    try {
        // Adiciona o delay de 1 segundo para evitar bloqueio da API
        await new Promise(resolve => setTimeout(resolve, 1000));

        let res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryCompleta)}&limit=1`, {
            headers: { 'Accept-Language': 'pt-BR' }
        });
        let data = await res.json();
        
        if (data && data.length > 0) {
            window.exibirNoMapa(parseFloat(data[0].lat), parseFloat(data[0].lon), false); 
        } else {
            if(isManual) notify("Endereço exato não localizado. Ajuste os dados ou clique manualmente no mapa.", "error");
        }
    } catch (e) {
        console.error("Erro na busca de satélite:", e);
        if(isManual) notify("Falha de comunicação com o servidor de mapas.", "error");
    }
}

// Responsável por instanciar o pin no mapa Leaflet.js
window.exibirNoMapa = function(lat, lng, isManual = false) {
    const inputLat = document.getElementById('iti-lat');
    const inputLng = document.getElementById('iti-lng');
    // Atualiza os inputs bloqueados em tela
    if(inputLat && inputLng) {
        inputLat.value = lat;
        inputLng.value = lng;
    }
    if (mapPontoGeografico) {
        if (markerPontoGeografico) {
            mapPontoGeografico.removeLayer(markerPontoGeografico);
        }
        mapPontoGeografico.setView([lat, lng], 16);
        // Define a cor de destaque da marcação
        const iconColor = isManual ? '#FF8200' : '#39FF14'; 
        // Ícone customizado renderizado diretamente por HTML/CSS para o Leaflet
        const customIcon = L.divIcon({
            className: 'custom-pin',
            html: `<i class="fa-solid fa-location-dot" style="color: ${iconColor}; font-size: 2.5rem; text-shadow: 0px 4px 6px rgba(0,0,0,0.5);"></i>`,
            iconSize: [30, 40],
            iconAnchor: [15, 40]
        });
        markerPontoGeografico = L.marker([lat, lng], { icon: customIcon }).addTo(mapPontoGeografico);
        if (isManual) {
            notify("Ponto geográfico ajustado manualmente no mapa.", "info");
        } else {
            notify("Coordenadas identificadas por satélite.", "success");
        }
    }
}
window.salvarPontoGeografico = async function() {
    const tipo = document.querySelector('input[name="iti-tipo-entidade"]:checked').value;
    const idOriginal = document.getElementById('iti-cliente-original-json').value ? JSON.parse(document.getElementById('iti-cliente-original-json').value).id_doc : null;
    const isHub = document.getElementById('iti-is-hub').checked;
    const nomePonto = document.getElementById('iti-nome-ponto').value.trim();
    const vinculoId = document.getElementById('iti-vinculo-id').value;
    const entidadeVinculada = document.getElementById('iti-busca-entidade').value.trim();
    const cep = document.getElementById('iti-cep-origem').value.replace(/\D/g, '');
    const rua = document.getElementById('iti-rua').value.trim();
    const num = document.getElementById('iti-num').value.trim();
    const bairro = document.getElementById('iti-bairro').value.trim();
    const cidUF = document.getElementById('iti-cid-origem').value.trim();
    const lat = document.getElementById('iti-lat').value;
    const lng = document.getElementById('iti-lng').value;
    // Trava de segurança: O roteirizador exige a coordenada lat/lng
    if(!nomePonto || !cep || cidUF.includes('Aguardando') || !lat || !lng) {
        notify("Preencha todos os dados e aguarde a marcação das coordenadas no mapa.", "error");
        return;
    }
    const isNew = document.getElementById('iti-is-new-address').value === "true";

    // Validação de Unicidade (CNPJ + Apelido)
    const snapshot = await db.collection('itinerarios')
        .where('vinculoRaw', '==', vinculoId)
        .where('nomePonto', '==', nomePonto)
        .get();

    if (!snapshot.empty) {
        let isDuplicate = true;
        // Se estiver editando, verifica se o documento encontrado é o mesmo que está sendo editado
        if (idOriginal && snapshot.docs[0].id === idOriginal) {
            isDuplicate = false;
        }
        if (isDuplicate) {
            notify("Erro: Já existe um ponto logístico com este Apelido para este CNPJ.", "error");
            return;
        }
    }

    const payload = {
        entidadeVinculada: entidadeVinculada,
        vinculoRaw: vinculoId,
        nomePonto: nomePonto,
        isArmazem: isHub,
        cep: document.getElementById('iti-cep-origem').value,
        endereco: `${rua}, ${num || 'S/N'} - ${bairro}`,
        enderecoCompleto: `${rua}, ${num || 'S/N'} - ${bairro}, ${cidUF}`,
        rua: rua,
        numero: num || 'S/N',
        bairro: bairro,
        cidadeUF: cidUF,
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        latitude: parseFloat(lat),
        longitude: parseFloat(lng),
        cadastradoPor: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };

    if (idOriginal && !isNew) {
        await db.collection('itinerarios').doc(idOriginal).set(payload, { merge: true });
    } else {
        await db.collection('itinerarios').add(payload);
    }

    // Espelhamento na Base Original (Atualiza o Cliente/Fornecedor caso seja ajuste de endereço principal)
    if (!isNew && document.getElementById('iti-cliente-original-json').value) {
        try {
            const entidadeObj = JSON.parse(document.getElementById('iti-cliente-original-json').value);
            if (entidadeObj.id_doc) {
                const col = tipo === 'CLI' ? 'clientes' : 'fornecedores';
                await db.collection(col).doc(entidadeObj.id_doc).update({
                    lat: parseFloat(lat),
                    lng: parseFloat(lng)
                });
            }
        } catch(e) { console.error("Erro na sincronização de metadados GEO:", e); }
    }
    notify("Ponto Geográfico e Rota salvos com sucesso!", "success");
    renderItinerarios(document.getElementById('workspace'));
}
// Garante a máscara no campo para não dar erro de Referência no HTML
window.applyCepMask = function(input) {
    let v = input.value.replace(/\D/g, '');
    if (v.length > 5) v = v.replace(/^(\d{5})(\d)/, '$1-$2');
    input.value = v.substring(0, 9);
}

window.buscaCepItinerarioMap = async function(cepId, cidId) {
    let cep = document.getElementById(cepId).value.replace(/\D/g, '');
    if (cep.length === 8) {
        try {
            let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
            let data = await response.json();
            if (!data.erro) {
                document.getElementById(cidId).value = `${data.localidade} / ${data.uf}`;
                if(document.getElementById('iti-rua')) document.getElementById('iti-rua').value = data.logradouro || '';
                if(document.getElementById('iti-bairro')) document.getElementById('iti-bairro').value = data.bairro || '';
                
                // Dispara o recálculo do GPS assim que a rua é atualizada pelo CEP
                window.validarGeolocalizacaoPonto(true);
            } else {
                notify("CEP não encontrado.", "warning");
            }
        } catch(e) {
            console.error("Erro no ViaCEP:", e);
        }
    }
}
window.buscarEntidadeDinamica = async function(val) {
    const lista = document.getElementById('iti-resultado-busca');
    const tipo = document.querySelector('input[name="iti-tipo-entidade"]:checked').value;
    if (val.length < 3) { lista.style.display = 'none'; return; }
    const dados = tipo === 'CLI' ? (window.clientesCacheGlobal || await StorageManager.getClientes()) : (window.fornecedoresCacheGlobal || await StorageManager.getFornecedores());
    const filtrados = dados.filter(d => (d.razao || '').toLowerCase().includes(val.toLowerCase()) || (d.documento || d.cnpj || '').includes(val)).slice(0, 10);
    if (filtrados.length > 0) {
        lista.innerHTML = filtrados.map(f => {
            const idDocStr = f.documento || f.cnpj;
            const fJson = encodeURIComponent(JSON.stringify(f));
            return `
            <div style="padding:12px 15px; border-bottom:1px solid #333; cursor:pointer;" onclick="window.selecionarEntidadeFromBusca('${fJson}', '${tipo}')" onmouseover="this.style.background='#333'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${window.formatarCnpjVisual(idDocStr)}</strong><br>${f.razao}
            </div>`
        }).join('');
        lista.style.display = 'block';
    } else { lista.style.display = 'none'; }
}
window.selecionarEntidadeFromBusca = function(fJsonEncoded, tipo) {
    document.getElementById('iti-resultado-busca').style.display = 'none';
    const entidade = JSON.parse(decodeURIComponent(fJsonEncoded));
    const id = entidade.documento || entidade.cnpj;
    document.getElementById('iti-busca-entidade').value = entidade.razao;
    document.getElementById('iti-vinculo-id').value = id;
    document.getElementById('iti-cnpj-cpf').value = window.formatarCnpjVisual(id);
    let isNewAddress = false;
    if (tipo === 'CLI') {
        if(!confirm("Deseja utilizar o endereço JÁ CADASTRADO para este cliente?\n\nClique em [Cancelar] se for cadastrar um NOVO ENDEREÇO (filial) para este mesmo CNPJ.")) isNewAddress = true;
    }
    document.getElementById('iti-is-new-address').value = isNewAddress ? "true" : "false";
    document.getElementById('iti-cliente-original-json').value = JSON.stringify(entidade);
    
    if (!isNewAddress) {
        document.getElementById('iti-nome-ponto').value = entidade.fantasia || entidade.apelido || entidade.razao;
        let cepVal = entidade.cep || '';
        if(cepVal.length === 8 && !cepVal.includes('-')) cepVal = cepVal.substring(0,5)+'-'+cepVal.substring(5);
        document.getElementById('iti-cep-origem').value = cepVal;
        document.getElementById('iti-rua').value = entidade.rua || '';
        document.getElementById('iti-num').value = entidade.numero || '';
        document.getElementById('iti-bairro').value = entidade.bairro || '';
        if (entidade.cidade && entidade.uf) document.getElementById('iti-cid-origem').value = `${entidade.cidade} / ${entidade.uf}`;
        
        // Parsing Seguro das Coordenadas
        let latParsed = parseFloat(entidade.lat || entidade.latitude);
        let lngParsed = parseFloat(entidade.lng || entidade.longitude);
        
        if(!isNaN(latParsed) && !isNaN(lngParsed)) {
            window.exibirNoMapa(latParsed, lngParsed, false);
        } else if(entidade.cidade) { 
            // Dispara a busca automática visual para tentar preencher o GPS
            window.validarGeolocalizacaoPonto(true); 
            notify("Ajuste o endereço importado se necessário e valide as coordenadas no mapa.", "info");
        }
    } else {
        document.getElementById('iti-nome-ponto').value = ""; document.getElementById('iti-cep-origem').value = "";
        document.getElementById('iti-rua').value = ""; document.getElementById('iti-num').value = "";
        document.getElementById('iti-bairro').value = ""; document.getElementById('iti-cid-origem').value = "";
    }
}
window.selecionarEntidade = async function(id, tipo) {
    document.getElementById('iti-resultado-busca').style.display = 'none';
    let entidade = null;
    if (tipo === 'CLI') {
        const base = window.clientesCacheGlobal || await StorageManager.getClientes();
        entidade = base.find(c => c.documento === id);
    } else if (tipo === 'FOR') {
        const base = window.fornecedoresCacheGlobal || await StorageManager.getFornecedores();
        entidade = base.find(f => f.cnpj === id);
    }
    if (entidade) {
        document.getElementById('iti-busca-entidade').value = entidade.razao;
        document.getElementById('iti-vinculo-id').value = id;
        document.getElementById('iti-cnpj-cpf').value = window.formatarCnpjVisual(id);
        let isNewAddress = false;
        if (tipo === 'CLI') {
            if(!confirm("Deseja utilizar o endereço JÁ CADASTRADO para este cliente?\n\nClique em [Cancelar] se for cadastrar um NOVO ENDEREÇO (filial) para este mesmo CNPJ.")) {
                isNewAddress = true;
            }
        }
        document.getElementById('iti-is-new-address').value = isNewAddress ? "true" : "false";
        document.getElementById('iti-cliente-original-json').value = JSON.stringify(entidade);
        
        if (!isNewAddress) {
            document.getElementById('iti-nome-ponto').value = entidade.fantasia || entidade.apelido || entidade.razao;
            let cepVal = entidade.cep || '';
            if(cepVal.length === 8 && !cepVal.includes('-')) cepVal = cepVal.substring(0,5)+'-'+cepVal.substring(5);
            document.getElementById('iti-cep-origem').value = cepVal;
            document.getElementById('iti-rua').value = entidade.rua || '';
            document.getElementById('iti-num').value = entidade.numero || '';
            document.getElementById('iti-bairro').value = entidade.bairro || '';
            if (entidade.cidade && entidade.uf) document.getElementById('iti-cid-origem').value = `${entidade.cidade} / ${entidade.uf}`;
            
            let latParsed = parseFloat(entidade.lat || entidade.latitude);
            let lngParsed = parseFloat(entidade.lng || entidade.longitude);
            
            if(!isNaN(latParsed) && !isNaN(lngParsed) && typeof window.exibirNoMapa === 'function') {
                window.exibirNoMapa(latParsed, lngParsed, false);
            } else if(entidade.cidade) {
                window.validarGeolocalizacaoPonto(true);
                notify("Ajuste o endereço importado se necessário e valide as coordenadas no mapa.", "info");
            }
        } else {
            document.getElementById('iti-nome-ponto').value = "";
            document.getElementById('iti-nome-ponto').placeholder = "Apelido do Novo Galpão...";
            document.getElementById('iti-cep-origem').value = "";
            document.getElementById('iti-rua').value = "";
            document.getElementById('iti-num').value = "";
            document.getElementById('iti-bairro').value = "";
            document.getElementById('iti-cid-origem').value = "";
            notify("Preencha os dados do novo local de entrega.", "info");
        }
    }
}
window.limparBuscaEntidade = function() {
    document.getElementById('iti-busca-entidade').value = '';
    document.getElementById('iti-vinculo-id').value = '';
    document.getElementById('iti-cnpj-cpf').value = '';
    document.getElementById('iti-is-hub').checked = false;
    document.getElementById('iti-resultado-busca').style.display = 'none';
}
window.formatarCnpjVisual = function(val) {
    if(!val) return '';
    let v = val.replace(/\D/g, '');
    if(v.length === 11) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    if(v.length === 14) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    return v;
}

window.editarItinerario = async function(id_doc) {
    const itinerariosDB = await StorageManager.getItinerarios();
    const it = itinerariosDB.find(i => i.id_doc === id_doc);
    if (!it) return;

    // Detecta o tipo pelo prefixo (ITI_CLI ou ITI_FOR)
    const tipoVal = id_doc.includes('_FOR_') ? 'FOR' : 'CLI';
    const radioEl = document.querySelector(`input[name="iti-tipo-entidade"][value="${tipoVal}"]`);
    if(radioEl) radioEl.checked = true;

    document.getElementById('iti-is-hub').checked = it.isArmazem || false;
    document.getElementById('iti-busca-entidade').value = it.entidadeVinculada || '';
    document.getElementById('iti-vinculo-id').value = it.vinculoRaw || '';
    document.getElementById('iti-cnpj-cpf').value = window.formatarCnpjVisual(it.vinculoRaw || '');
    document.getElementById('iti-nome-ponto').value = it.nomePonto || '';
    
    // Controle de Edição para não gerar duplicação de ID
    document.getElementById('iti-is-new-address').value = "false";
    
    // Salva o ID original no hidden para garantir overwrite
    let hiddenOriginalJson = document.getElementById('iti-cliente-original-json');
    if(!hiddenOriginalJson) {
        hiddenOriginalJson = document.createElement('input');
        hiddenOriginalJson.type = 'hidden';
        hiddenOriginalJson.id = 'iti-cliente-original-json';
        document.querySelector('.prop-group').appendChild(hiddenOriginalJson);
    }
    // Armazena a info crua para manter rastro na hora de salvar
    hiddenOriginalJson.value = JSON.stringify({id_doc: id_doc, originalId: id_doc});

    document.getElementById('iti-cep-origem').value = it.cep || '';
    document.getElementById('iti-rua').value = it.rua || '';
    document.getElementById('iti-num').value = it.numero || '';
    document.getElementById('iti-bairro').value = it.bairro || '';
    document.getElementById('iti-cid-origem').value = it.cidadeUF || '';

    // Dispara marcação no mapa se houver coordenada prévia
    if (it.lat && it.lng) {
        window.exibirNoMapa(parseFloat(it.lat), parseFloat(it.lng), false);
    }
    
    // Rola para o topo do formulário
    document.querySelector('.props-container').scrollIntoView({behavior: "smooth"});
    notify("Modo de edição ativado. Salvar irá sobrescrever o ponto atual.", "info");
}

window.excluirItinerario = async function(id_doc) {
    if(!confirm(`ATENÇÃO: Deseja excluir permanentemente este ponto logístico?\nIsto pode afetar roteirizações pendentes associadas a ele.`)) return;
    try {
        await db.collection('itinerarios').doc(id_doc).delete();
        notify("Ponto Logístico removido com sucesso.", "success");
        renderItinerarios(document.getElementById('workspace'));
    } catch(e) {
        console.error(e);
        notify("Erro ao excluir do banco de dados.", "error");
    }
}

/* =========================================
   MÓDULO CADASTROS: TABELAS DE FRETE E MATRIZ LOGÍSTICA
   ========================================= */
window.maskMoneyBRL = function(input) {
    let v = input.value.replace(/\D/g, '');
    if(!v) { input.value = ''; return; }
    v = (v/100).toFixed(2) + '';
    v = v.replace(".", ",");
    v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
    input.value = "R$ " + v;
}
window.maskPercent = function(input) {
    let v = input.value.replace(/\D/g, '');
    if(!v) { input.value = ''; return; }
    v = (v/1000).toFixed(3) + '';
    v = v.replace(".", ",");
    input.value = v + "%";
}
window.unmaskNum = function(val) {
    if(!val) return 0;
    let v = val.replace('R$ ','').replace('%','').replace(/\./g, '').replace(',', '.');
    return parseFloat(v) || 0;
}
window.atualizarUFsRegiao = function() {
    const regiao = document.getElementById('tf-regiao').value;
    const ufsInput = document.getElementById('tf-ufs');
    const map = {
        'NORTE': 'AC, AP, AM, PA, RO, RR, TO',
        'NORDESTE': 'AL, BA, CE, MA, PB, PE, PI, RN, SE',
        'CENTRO-OESTE': 'DF, GO, MT, MS',
        'SUDESTE': 'ES, MG, RJ, SP',
        'SUL': 'PR, RS, SC'
    };
    ufsInput.value = map[regiao] || '';
}
window.buscarTranspFrete = async function(termo) {
    const lista = document.getElementById('tf-resultado-transp');
    if (!termo || termo.length < 3) { lista.style.display = 'none'; return; }
    // Busca no cache ou no banco
    const transps = window.transpsCacheGlobal || await StorageManager.getTransportadoras();
    if (!window.transpsCacheGlobal) window.transpsCacheGlobal = transps;
    const t = termo.toLowerCase();
    const filtrados = transps.filter(tr => 
        (tr.razao && tr.razao.toLowerCase().includes(t)) || 
        (tr.cnpj && tr.cnpj.includes(t))
    ).slice(0, 10);
    if (filtrados.length > 0) {
        lista.innerHTML = filtrados.map(tr => `
            <div style="padding:10px 15px; border-bottom:1px solid #333; cursor:pointer;" onclick="window.selecionarTranspFrete('${tr.cnpj}', '${tr.razao}')" onmouseover="this.style.background='#333'" onmouseout="this.style.background='transparent'">
                <strong style="color:var(--eletra-aqua);">${tr.cnpj}</strong><br>${tr.razao}
            </div>
        `).join('');
        lista.style.display = 'block';
    } else {
        lista.style.display = 'none';
    }
}
window.selecionarTranspFrete = function(cnpj, razao) {
    document.getElementById('tf-resultado-transp').style.display = 'none';
    document.getElementById('tf-busca-transp').value = razao;
    document.getElementById('tf-transp-id').value = cnpj;
    document.getElementById('tf-cnpj-display').value = window.formatarCnpjVisual(cnpj);
}
window.switchTabelaModal = function() {
    const val = document.getElementById('tf-tipo-modal').value;
    document.getElementById('tf-view-lotacao').style.display = val === 'RODOVIARIO_LOTACAO' ? 'block' : 'none';
    document.getElementById('tf-view-fracionado').style.display = val === 'RODOVIARIO_FRACIONADO' ? 'block' : 'none';
    document.getElementById('tf-view-aereo').style.display = val === 'AEREO' ? 'block' : 'none';
    document.getElementById('tf-view-cabotagem').style.display = val === 'CABOTAGEM' ? 'block' : 'none';
}
async function renderTabelasFrete(container) {
    if (!checkCadastroAccess()) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>O acesso ao módulo de Cadastros é restrito a usuários MASTER, GESTOR ou perfil USER da área de Fretes.</p></div>`; return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando matriz de custos...</div>';
    const tabelas = await StorageManager.getTabelasFrete();
    // --- 1. Ajuste da Aba de Acordos Ativos (Rastreabilidade) ---
    let rows = tabelas.map(t => {
        let dataStr = t.timestamp ? new Date(t.timestamp).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A';
        return `
        <tr style="border-bottom:1px solid #333;">
            <td>
                <strong style="color:white;">${t.transportadoraNome}</strong><br>
                <span style="font-size:0.65rem; color:var(--eletra-aqua);">CNPJ: ${window.formatarCnpjVisual(t.transportadoraCnpj)}</span>
            </td>
            <td>
                <span style="color:var(--eletra-orange); font-weight:bold;">${t.modal || 'ROD. LOTAÇÃO'}</span><br>
                <span style="font-size:0.65rem; color:#888;">${t.geografia || '-'}</span>
            </td>
            <td>
                <span style="font-size:0.75rem; color:#ccc;"><i class="fa-solid fa-user"></i> Por: ${t.user || 'Sistema'}</span><br>
                <span style="font-size:0.7rem; color:#39FF14;"><i class="fa-solid fa-calendar-check"></i> Vigência: ${dataStr}</span>
            </td>
            <td style="text-align:right;">
                <button class="mark-btn btn-del-tf" data-id="${t.id_doc}" style="padding:4px 8px; color:#FF3131; border-color:#FF3131;" title="Excluir"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
        `;
    }).join('');

    const template = document.getElementById('tpl-tabela-frete');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-tabela-frete não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);

    const countBadge = clone.getElementById('tf-count');
    if (countBadge) countBadge.textContent = tabelas.length;

    const tbodyTabelas = clone.getElementById('tbody-tabelas-frete');
    if (tbodyTabelas) tbodyTabelas.innerHTML = rows || '<tr><td colspan="4" style="text-align:center;">Nenhuma tabela cadastrada.</td></tr>';

    // --- 2. Geração Dinâmica da Matriz de Lotação (Todas as Regiões Visíveis) ---
    const regioesData = [
        { id: 'NORTE', ufs: 'AC, AP, AM, PA, RO, RR, TO' },
        { id: 'NORDESTE', ufs: 'AL, BA, CE, MA, PB, PE, PI, RN, SE' },
        { id: 'CENTRO-OESTE', ufs: 'DF, GO, MT, MS' },
        { id: 'SUDESTE', ufs: 'ES, MG, RJ, SP' },
        { id: 'SUL', ufs: 'PR, RS, SC' }
    ];
    const veiculos = [
        { id: '2e', desc: '2 Eixos (VUC/Toco/3/4)' },
        { id: '3e', desc: '3 Eixos (Truck)' },
        { id: '4e', desc: '4 Eixos (Bitruck)' },
        { id: '5e', desc: '5/6 Eixos (Carreta)' }
    ];
    let lotacaoRows = '';
    regioesData.forEach(reg => {
        veiculos.forEach((v, index) => {
            lotacaoRows += `<tr style="border-bottom: ${index === 3 ? '2px solid var(--eletra-aqua)' : '1px solid #333'};">`;
            // O Rowspan garante que Região e UF só apareçam na primeira linha de cada bloco
            if (index === 0) {
                lotacaoRows += `<td rowspan="4" style="vertical-align:middle; font-weight:bold; color:var(--eletra-orange);">${reg.id}</td>`;
                lotacaoRows += `<td rowspan="4" style="vertical-align:middle; font-size:0.75rem; color:#888; max-width:120px; white-space:normal;">${reg.ufs}</td>`;
            }
            lotacaoRows += `<td>${v.desc}</td>`;
            lotacaoRows += `<td><input type="text" id="tf-lot-km-${reg.id}-${v.id}" placeholder="R$ 0,00" style="width:100%; border:1px solid #333; background:#000; color:#fff; padding:6px;"></td>`;
            lotacaoRows += `<td><input type="text" id="tf-lot-dia-${reg.id}-${v.id}" placeholder="R$ 0,00" style="width:100%; border:1px solid #333; background:#000; color:#fff; padding:6px;"></td>`;
            lotacaoRows += `</tr>`;
        });
    });

    const tbodyLotacao = clone.getElementById('tbody-lotacao');
    if (tbodyLotacao) tbodyLotacao.innerHTML = lotacaoRows;

    const mainContainer = clone.getElementById('tabela-frete-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                const targetId = tabBtn.getAttribute('data-target');
                if (targetId) {
                    const propsContainer = tabBtn.closest('.props-container');
                    propsContainer.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                    propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                    const target = document.getElementById(targetId);
                    if(target) target.classList.add('active');
                    tabBtn.classList.add('active');
                }
                return;
            }

            if (e.target.closest('#btn-save-tf')) {
                window.salvarTabelaFrete();
                return;
            }

            const btnDelTf = e.target.closest('.btn-del-tf');
            if (btnDelTf) {
                if(confirm("Deseja realmente excluir esta tabela de frete? (Em desenvolvimento)")) {
                    notify("Função de exclusão em desenvolvimento.", "info");
                }
            }
        });

        mainContainer.addEventListener('keyup', function(e) {
            if (e.target.id === 'tf-busca-transp') {
                window.buscarTranspFrete(e.target.value);
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'tf-tipo-modal') {
                window.switchTabelaModal();
            }
        });
        
        mainContainer.addEventListener('input', function(e) {
            if (e.target.tagName === 'INPUT') {
                const isMoney = e.target.id.startsWith('tf-lot-') || e.target.id.startsWith('tf-frac-kg') || e.target.id.startsWith('tf-frac-fixo') || e.target.id.startsWith('tf-frac-despacho') || e.target.id.startsWith('tf-aer-') || e.target.id.startsWith('tf-cab-') || e.target.id.startsWith('tf-cap-') || e.target.id === 'tf-ajudante' || e.target.id === 'tf-plataforma';
                
                if (isMoney) window.maskMoneyBRL(e.target);
                if (e.target.id === 'tf-frac-gris' || e.target.id.startsWith('tf-adv-')) window.maskPercent(e.target);
            }
        });
    }

    container.appendChild(clone);
}
window.salvarTabelaFrete = async function() {
    const transpNome = document.getElementById('tf-busca-transp').value.trim();
    const transpCnpj = document.getElementById('tf-transp-id').value.trim();
    const tipoModal = document.getElementById('tf-tipo-modal').value;
    
    // CAPTURA A FLAG TARGET (com verificação defensiva caso o DOM não tenha o elemento)
    const isTargetEl = document.getElementById('tf-is-target');
    const isTarget = isTargetEl ? isTargetEl.checked : false;

    // VALIDAÇÃO FLEXÍVEL: Exige transportadora APENAS se NÃO for uma tabela Target
    if(!isTarget && (!transpNome || !transpCnpj)) { 
        notify("Selecione a transportadora para vincular o custo ou marque como Target.", "error"); 
        return; 
    }

    const payload = {
        // Se for target, preenche com nomes padrão para não quebrar queries futuras
        transportadoraNome: isTarget ? "TABELA REFERENCIAL (TARGET)" : transpNome,
        transportadoraCnpj: isTarget ? "00000000000000" : transpCnpj,
        isTarget: isTarget, // Flag essencial gravada no DB
        modal: tipoModal,
        acessorios: {
            capPalete: window.unmaskNum(document.getElementById('tf-cap-palete').value),
            capTon: window.unmaskNum(document.getElementById('tf-cap-ton').value),
            capVol: window.unmaskNum(document.getElementById('tf-cap-vol').value),
            ajudante: window.unmaskNum(document.getElementById('tf-ajudante').value),
            plataforma: window.unmaskNum(document.getElementById('tf-plataforma').value)
        },
        adValorem: {
            ate1M: window.unmaskNum(document.getElementById('tf-adv-1').value),
            de1Ma2_5M: window.unmaskNum(document.getElementById('tf-adv-2').value),
            acima2_5M: window.unmaskNum(document.getElementById('tf-adv-3').value)
        },
        user: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };

    if (tipoModal === 'RODOVIARIO_LOTACAO') {
        payload.geografia = 'ABRANGÊNCIA NACIONAL';
        payload.matrizRegioes = {};
        const regioesSalvar = ['NORTE', 'NORDESTE', 'CENTRO-OESTE', 'SUDESTE', 'SUL'];
        const eixosMap = {'2e': '2_EIXOS', '3e': '3_EIXOS', '4e': '4_EIXOS', '5e': '5_EIXOS'};
        regioesSalvar.forEach(r => {
            payload.matrizRegioes[r] = {};
            for (let e in eixosMap) {
                payload.matrizRegioes[r][eixosMap[e]] = {
                    km: window.unmaskNum(document.getElementById(`tf-lot-km-${r}-${e}`).value),
                    diaria: window.unmaskNum(document.getElementById(`tf-lot-dia-${r}-${e}`).value)
                };
            }
        });
    } else if (tipoModal === 'RODOVIARIO_FRACIONADO') {
        payload.geografia = document.getElementById('tf-frac-uf').value.toUpperCase();
        payload.matrizFaixas = {
            'ate50kg': { kg: window.unmaskNum(document.getElementById('tf-frac-kg1').value), fixo: window.unmaskNum(document.getElementById('tf-frac-fixo1').value) },
            'ate100kg': { kg: window.unmaskNum(document.getElementById('tf-frac-kg2').value), fixo: window.unmaskNum(document.getElementById('tf-frac-fixo2').value) },
            'acima100kg': { kg: window.unmaskNum(document.getElementById('tf-frac-kg3').value), fixo: window.unmaskNum(document.getElementById('tf-frac-fixo3').value) }
        };
        payload.taxas = { despacho: window.unmaskNum(document.getElementById('tf-frac-despacho').value), gris: window.unmaskNum(document.getElementById('tf-frac-gris').value) };
    } else if (tipoModal === 'AEREO') {
        payload.origem = document.getElementById('tf-aer-origem').value.toUpperCase();
        payload.destino = document.getElementById('tf-aer-destino').value.toUpperCase();
        payload.geografia = `${payload.origem} > ${payload.destino}`;
        payload.taxas = { min: window.unmaskNum(document.getElementById('tf-aer-min').value), kg: window.unmaskNum(document.getElementById('tf-aer-kg').value), awb: window.unmaskNum(document.getElementById('tf-aer-awb').value) };
    } else if (tipoModal === 'CABOTAGEM') {
        payload.origem = document.getElementById('tf-cab-origem').value.toUpperCase();
        payload.destino = document.getElementById('tf-cab-destino').value.toUpperCase();
        payload.geografia = `${payload.origem} > ${payload.destino}`;
        payload.matrizConteiner = {
            '20FT': window.unmaskNum(document.getElementById('tf-cab-20').value),
            '40FT': window.unmaskNum(document.getElementById('tf-cab-40').value),
            'LCL': window.unmaskNum(document.getElementById('tf-cab-lcl').value)
        };
    }
    
    await StorageManager.saveTabelaFrete(payload);
    notify("Matriz Comercial salva com sucesso!", "success");
    renderTabelasFrete(document.getElementById('workspace'));
}
window.applyCpfCnpjMask = function(input) {
    let v = input.value.replace(/\D/g, ''); // Remove tudo o que não é dígito
    if (v.length <= 11) { // Formata como CPF
        v = v.replace(/(\d{3})(\d)/, '$1.$2');
        v = v.replace(/(\d{3})(\d)/, '$1.$2');
        v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    } else { // Formata como CNPJ
        v = v.replace(/^(\d{2})(\d)/, '$1.$2');
        v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
        v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
        v = v.replace(/(\d{4})(\d)/, '$1-$2');
    }
    input.value = v.substring(0, 18); // Limita ao tamanho máximo do CNPJ formatado
}