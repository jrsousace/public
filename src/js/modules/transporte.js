export const name = 'TRANSPORTE';
export function init() {
    console.log('Módulo TRANSPORTE inicializado e funções globais vinculadas.');
}

/* ==========================================================
   MÓDULO VIAGENS (MURAL) E MODAL DE EDIÇÃO MULTI-STOP
   ========================================================== */
window.renderViagens = async function(container) {
    if (ROLE_PERMISSIONS[CURRENT_USER.role].level < 1) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>Você não tem permissão para acessar as Viagens.</p></div>`;
        return;
    }

    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando mural de fretes...</div>';
    
    const isFinanceiro = document.getElementById('view-breadcrumb')?.innerText.includes('FINANCEIRO');

    try {
        const viagens = await StorageManager.getViagens();
        const transportadoras = await StorageManager.getTransportadoras();
        
        let viagensAtivas = viagens.filter(v => v.status !== 'FINALIZADO' && v.status !== 'CANCELADA');
        
        let lancesEnviados = [];
        if (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1) {
            const userCnpj = String(CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '');
            
            viagensAtivas = viagensAtivas.filter(v => {
                const docCnpj = String(v.transportadoraCNPJ || "").replace(/\D/g, '');
                return (
                    v.statusTracking === 'OE DISPONÍVEL' || 
                    v.statusTracking === 'PUBLICADA (NO MURAL)' ||
                    v.status === 'AGUARDANDO ALOCAÇÃO' || 
                    docCnpj === userCnpj
                );
            });

            const snapLances = await db.collection('bid_lances').where('transportadoraCnpj', '==', userCnpj).get();
            lancesEnviados = snapLances.docs.filter(d => d.data().status === 'AGUARDANDO').map(d => d.data().viagemId);
        }

        let htmlRows = viagensAtivas.sort((a, b) => new Date(b.dataCriacao) - new Date(a.dataCriacao)).map(v => {
            let paradasCount = v.paradas ? v.paradas.length : 0;
            let placaHtml = v.placa ? `<span style="color:var(--eletra-aqua); font-size:0.75rem;">Placa: ${v.placa}</span>` : '<span style="color:#888; font-size:0.75rem;">A Definir</span>';
            let transpHtml = v.transportadora ? `<span style="color:#aaa; font-size:0.75rem;">Transp: ${v.transportadora}</span>` : '<span style="color:#aaa; font-size:0.75rem;">Mural Aberto (Spot)</span>';

            let statusVisor = v.statusTracking || v.status;
            let corStatus = '#aaa';
            if (statusVisor === 'OE DISPONÍVEL' || statusVisor === 'PUBLICADA (NO MURAL)') corStatus = '#39FF14'; 
            else if (statusVisor === 'FRETE CAPTADO' || statusVisor === 'AGUARDANDO ALOCAÇÃO') corStatus = 'var(--eletra-orange)';

            let slaHtml = '';
            if (statusVisor === 'FRETE CAPTADO' && v.deadlineComparecimento) {
                const now = new Date();
                const deadline = new Date(v.deadlineComparecimento);
                const diffHoras = (deadline - now) / (1000 * 60 * 60);
                
                if (diffHoras < 0) {
                    slaHtml = `<br><span style="background:#FF3131; color:white; padding:2px 5px; border-radius:3px; font-size:0.65rem; font-weight:bold; margin-top:5px; display:inline-block;"><i class="fa-solid fa-fire"></i> SLA ESTOURADO</span>`;
                } else if (diffHoras <= 6) {
                    slaHtml = `<br><span style="background:var(--eletra-orange); color:white; padding:2px 5px; border-radius:3px; font-size:0.65rem; font-weight:bold; margin-top:5px; display:inline-block;"><i class="fa-solid fa-triangle-exclamation"></i> RISCO ATRASO (${Math.floor(diffHoras)}h)</span>`;
                } else {
                    slaHtml = `<br><span style="background:#39FF14; color:black; padding:2px 5px; border-radius:3px; font-size:0.65rem; font-weight:bold; margin-top:5px; display:inline-block;"><i class="fa-solid fa-check"></i> NO PRAZO (${Math.floor(diffHoras)}h)</span>`;
                }
            }

            // AVALIAÇÃO DOS BOTÕES DEVE OCORRER ANTES DO RETURN
            let btnAcoes = '';
            let btnDetalhes = `<button class="mark-btn btn-detalhes-viagem" data-id="${v.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; margin-right:5px;" title="Ver Detalhes"><i class="fa-solid fa-eye"></i> DETALHES</button>`;

            if (ROLE_PERMISSIONS[CURRENT_USER.role].level >= 2) {
                let btnAnalise = '';
                if (statusVisor === 'OE DISPONÍVEL' || statusVisor === 'PUBLICADA (NO MURAL)') {
                    btnAnalise = `<button class="mark-btn btn-sala-negociacao" data-id="${v.id_doc}" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; margin-right:5px;" title="Analisar Propostas"><i class="fa-solid fa-gavel"></i> SALA DE NEGOCIAÇÃO</button>`;
                } else if (statusVisor === 'FRETE CAPTADO' || statusVisor === 'EM TRÂNSITO' || statusVisor === 'PRONTO PARA INÍCIO') {
                    btnAnalise = `<button class="mark-btn btn-dossie-pdf" data-id="${v.id_doc}" style="border-color:#FF8200; color:#FF8200; padding:4px 8px; margin-right:5px;" title="Baixar Auditoria"><i class="fa-solid fa-file-pdf"></i> AUDITORIA</button>`;
                }

                btnAcoes = `
                    ${btnDetalhes}
                    ${btnAnalise}
                    <button class="mark-btn btn-edit-viagem" data-id="${v.id_doc}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px;" title="Editar / Alocar"><i class="fa-solid fa-pen"></i></button>
                    <button class="mark-btn btn-del-viagem" data-id="${v.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px;" title="Excluir"><i class="fa-solid fa-trash"></i></button>
                `;
            } else if (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1) {
                if (statusVisor === 'OE DISPONÍVEL' || statusVisor === 'PUBLICADA (NO MURAL)') {
                    if (lancesEnviados.includes(v.id_doc)) {
                        btnAcoes = `${btnDetalhes}<span style="font-size:0.75rem; color:var(--eletra-orange); font-weight:bold;"><i class="fa-solid fa-clock"></i> PROPOSTA EM ANÁLISE</span>`;
                    } else {
                    btnAcoes = `${btnDetalhes}<button class="mark-btn apply btn-enviar-proposta" data-id="${v.id_doc}" data-oe="${v.oe}" data-tipo="${v.tipoOperacao || v.fluxo || 'INBOUND'}" style="border-color:#39FF14; color:#39FF14; padding:4px 8px;"><i class="fa-solid fa-hand-holding-dollar"></i> ENVIAR PROPOSTA</button>`;
                    }
                } else if (v.transportadoraCNPJ === String(CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '')) {
                    if(statusVisor === 'FRETE CAPTADO') {
                        if (v.fluxo === 'INBOUND') {
                            btnAcoes = `${btnDetalhes}<span style="font-size:0.75rem; color:#39FF14; font-weight:bold;"><i class="fa-solid fa-check-double"></i> COLETA APROVADA (FIM)</span>`;
                        } else {
                            btnAcoes = `${btnDetalhes}<button class="mark-btn apply btn-informar-placa" data-id="${v.id_doc}" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua); padding:4px 8px;"><i class="fa-solid fa-truck-user"></i> INFORMAR PLACA / MOTORISTA</button>`;
                        }
                    } else {
                        btnAcoes = `${btnDetalhes}<span style="font-size:0.7rem; color:#aaa;">Vinculado à sua Frota</span>`;
                    }
                }
            }

            return `
            <tr style="border-bottom:1px solid #333; cursor:pointer;" class="row-hover row-viagem-toggle" data-target="detalhe-${v.id_doc}">
                <td><strong style="color:white;"><i class="fa-solid fa-truck"></i> ${v.id_doc}</strong><br>${transpHtml}</td>
                <td><span style="color:var(--text-silver);">${paradasCount} Paradas</span><br><span style="font-size:0.7rem; color:#888;">Rota Multi-stop <i class="fa-solid fa-chevron-down" style="font-size:0.6rem; margin-left:5px;"></i></span></td>
                <td><strong style="color:white;">R$ ${v.valorFechado ? v.valorFechado.toLocaleString('pt-BR', {minimumFractionDigits:2}) : (v.valorTotalStr || 'A Negociar')}</strong><br><span style="font-size:0.7rem; color:#aaa;">${v.pesoTotal || '0'} Kg</span></td>
                <td>${placaHtml}<br><span style="font-size:0.7rem; color:#888;">Mot: ${v.motorista || 'A Definir'}</span></td>
                <td><span style="border:1px solid ${corStatus}; color:${corStatus}; padding:3px 8px; border-radius:4px; font-size:0.7rem; font-weight:bold;">${statusVisor}</span>${slaHtml}</td>
                <td style="text-align:right; white-space:nowrap;">${btnAcoes}</td>
            </tr>
            <tr id="detalhe-${v.id_doc}" style="display:none; background:rgba(0,0,0,0.2);">
                <td colspan="6" style="padding:15px; border-bottom:1px solid #333;">
                    <h5 style="color:var(--eletra-orange); margin-bottom:10px;"><i class="fa-solid fa-map-location-dot"></i> Roteiro de Entregas/Coletas</h5>
                    <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px;">
                        ${(v.paradas || []).map((p, i) => `
                            <div style="padding: 10px; border: 1px dashed #444; border-radius: 4px; background: rgba(255,255,255,0.02);">
                                <strong style="color:var(--eletra-aqua); font-size: 0.85rem;">${i+1}º Ponto:</strong> <span style="color: white; font-size: 0.85rem;">${p.cliente || 'Cliente'}</span> <br>
                                <span style="font-size:0.7rem; color:#aaa;">${p.cidade || ''}/${p.estado || ''} | ${p.endereco || '-'}</span>
                            </div>
                        `).join('')}
                    </div>
                </td>
            </tr>`;
        }).join('');

        const template = document.getElementById('tpl-viagens');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-viagens não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);

        const btnNovaViagemContainer = clone.getElementById('btn-nova-viagem-container');
        if (btnNovaViagemContainer) {
            if (ROLE_PERMISSIONS[CURRENT_USER.role].level >= 2 && !isFinanceiro) {
                btnNovaViagemContainer.innerHTML = `<button class="mark-btn action apply" id="btn-nova-viagem"><i class="fa-solid fa-plus"></i> NOVA VIAGEM / O.E.</button>`;
            }
        }

        const tbody = clone.getElementById('tbody-viagens');
        if (tbody) tbody.innerHTML = htmlRows || '<tr><td colspan="6" style="text-align:center; padding:20px; color:#888;">Nenhuma viagem ativa.</td></tr>';

        const mvTransp = clone.getElementById('mv-transp');
        if (mvTransp) {
            mvTransp.innerHTML = `<option value="">Mural Aberto (Spot)</option>` + 
                                 transportadoras.map(t => `<option value="${t.razaoSocial || t.razao}">${t.razaoSocial || t.razao}</option>`).join('');
        }

        const wrapper = clone.getElementById('viagens-container');
        
        wrapper.addEventListener('click', function(e) {
            const accToggle = e.target.closest('.row-viagem-toggle');
            if (accToggle && !e.target.closest('.mark-btn')) {
                const targetId = accToggle.getAttribute('data-target');
                const el = document.getElementById(targetId);
                if (el) el.style.display = el.style.display === 'none' ? 'table-row' : 'none';
            }

            if (e.target.closest('#btn-nova-viagem')) {
                window.abrirModalNovaViagem();
                return;
            }

            if (e.target.closest('#btn-close-nova-viagem')) {
                window.fecharModalNovaViagem();
                return;
            }

            if (e.target.closest('#btn-save-nova-viagem')) {
                window.handleSaveViagem();
                return;
            }

            if (e.target.closest('#btn-add-parada-viagem')) {
                window.adicionarNovaParadaUI();
                return;
            }

            const btnRemoveParada = e.target.closest('.btn-remove-parada');
            if (btnRemoveParada) {
                btnRemoveParada.parentElement.remove();
                if(typeof window.somarTotaisViagem === 'function') window.somarTotaisViagem();
                return;
            }

            const btnAddNF = e.target.closest('.btn-add-nf');
            if (btnAddNF) {
                window.adicionarNFUI(btnAddNF.getAttribute('data-id'));
                return;
            }

            const btnRemoveNF = e.target.closest('.btn-remove-nf');
            if (btnRemoveNF) {
                btnRemoveNF.parentElement.remove();
                if(typeof window.somarTotaisViagem === 'function') window.somarTotaisViagem();
                return;
            }

            const btnSala = e.target.closest('.btn-sala-negociacao');
            if (btnSala) {
                window.abrirSalaNegociacao(btnSala.getAttribute('data-id'));
                return;
            }

            const btnDossie = e.target.closest('.btn-dossie-pdf');
            if (btnDossie) {
                window.gerarDossiePDF(btnDossie.getAttribute('data-id'));
                return;
            }

            const btnEditViagem = e.target.closest('.btn-edit-viagem');
            if (btnEditViagem) {
                window.editarViagemCompleta(btnEditViagem.getAttribute('data-id'));
                return;
            }

            const btnDelViagem = e.target.closest('.btn-del-viagem');
            if (btnDelViagem) {
                window.excluirViagemCompleta(btnDelViagem.getAttribute('data-id'));
                return;
            }

            const btnDetalhesViagem = e.target.closest('.btn-detalhes-viagem');
            if (btnDetalhesViagem) {
                window.abrirModalDetalhesCarga(btnDetalhesViagem.getAttribute('data-id'));
                return;
            }

            const btnProposta = e.target.closest('.btn-enviar-proposta');
            if (btnProposta) {
                window.abrirModalPropostaFrete(btnProposta.getAttribute('data-id'), btnProposta.getAttribute('data-oe'), btnProposta.getAttribute('data-tipo'));
                return;
            }

            const btnPlaca = e.target.closest('.btn-informar-placa');
            if (btnPlaca) {
                window.abrirModalAlocacaoVeiculo(btnPlaca.getAttribute('data-id'));
                return;
            }
        });

        wrapper.addEventListener('input', function(e) {
            if (e.target.classList.contains('inp-qtd') || e.target.classList.contains('inp-valor')) {
                if (e.target.classList.contains('inp-valor')) window.maskCurrencyBRL(e.target);
                if(typeof window.somarTotaisViagem === 'function') window.somarTotaisViagem();
            }
        });

        container.appendChild(clone);

    } catch(e) {
        console.error(e);
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar viagens.</div>';
    }
}

window.contadorParadas = 0;
window.abrirModalNovaViagem = function() {
    document.getElementById('mv-id-doc').value = '';
    document.getElementById('mv-transp').value = '';
    document.getElementById('mv-placa').value = '';
    document.getElementById('mv-motorista').value = '';
    document.getElementById('container-paradas').innerHTML = '';
    contadorParadas = 0;
    adicionarNovaParadaUI(); // Adiciona a primeira parada vazia por padrão
    document.getElementById('modal-viagem-backdrop').style.display = 'block';
    document.getElementById('modal-nova-viagem').style.display = 'flex';
}

window.adicionarNovaParadaUI = function() {
    const container = document.getElementById('container-paradas');
    if (!container) return;
    const id = `parada-${contadorParadas++}`;
    const html = `
        <div id="${id}" class="parada-block" style="background:#111; border:1px solid #333; padding:15px; border-radius:5px; position:relative;">
            <button class="btn-remove-parada" style="position:absolute; top:10px; right:10px; background:none; border:none; color:#FF3131; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>
            <h5 style="color:#aaa; margin-bottom:10px;">Destino / Cliente</h5>
            <div style="display:grid; grid-template-columns:2fr 1fr 1fr; gap:10px; margin-bottom:10px;">
                <input type="text" id="cli-${id}" class="parada-cliente" placeholder="Nome do Cliente / Ponto" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
                <input type="text" id="cid-${id}" class="parada-cidade" placeholder="Cidade" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
                <input type="text" id="uf-${id}" class="parada-uf" placeholder="UF" maxlength="2" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; margin-bottom:10px;">
                <input type="text" id="end-${id}" class="parada-endereco" placeholder="Endereço / Bairro" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
                <input type="text" id="lat-${id}" class="parada-lat" placeholder="Latitude (Opcional)" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
                <input type="text" id="lng-${id}" class="parada-lng" placeholder="Longitude (Opcional)" style="background:#0B0E11; border:1px solid #333; color:white; padding:5px;">
            </div>
            <div style="background:#0B0E11; padding:10px; border:1px dashed #444; border-radius:4px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                    <span style="font-size:0.8rem; color:var(--eletra-orange);">Notas Fiscais vinculadas a esta entrega:</span>
                    <button class="mark-btn btn-add-nf" data-id="${id}" style="border-color:#aaa; color:#aaa; font-size:0.7rem; padding:2px 5px;"><i class="fa-solid fa-plus"></i> NF</button>
                </div>
                <div id="nfs-${id}" style="display:flex; flex-direction:column; gap:5px;"></div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', html);
    adicionarNFUI(id); 
}

window.adicionarNFUI = function(idParada) {
    const container = document.getElementById(`nfs-${idParada}`);
    if (!container) return;
    const html = `
        <div class="nf-row" style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 30px; gap:5px; align-items:center;">
            <input type="text" class="inp-nf" placeholder="Nº NF" style="background:#1A1D21; border:1px solid #333; color:white; padding:4px; font-size:0.8rem;">
            <input type="text" class="inp-ped" placeholder="Pedido SAP" style="background:#1A1D21; border:1px solid #333; color:white; padding:4px; font-size:0.8rem;">
            <input type="number" class="inp-qtd" placeholder="Peso(Kg) / Vol" style="background:#1A1D21; border:1px solid #333; color:white; padding:4px; font-size:0.8rem;">
            <input type="text" class="inp-valor" placeholder="R$ Valor" style="background:#1A1D21; border:1px solid #333; color:white; padding:4px; font-size:0.8rem;">
            <button class="btn-remove-nf" style="background:none; border:none; color:#FF3131; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', html);
}

window.somarTotaisViagem = function() {
    let sumPeso = 0;
    let sumValor = 0;
    document.querySelectorAll('#container-paradas .nf-row').forEach(r => {
        let valNF = r.querySelector('.inp-valor').value;
        let numValor = valNF ? parseFloat(valNF.replace('R$ ','').replace(/\./g,'').replace(',','.')) : 0;
        let numPeso = parseFloat(r.querySelector('.inp-qtd').value) || 0;
        sumPeso += numPeso;
        sumValor += numValor;
    });
    
    let pesoTotalEl = document.getElementById('mv-peso-total');
    let valorTotalEl = document.getElementById('mv-valor-total');
    
    if (pesoTotalEl) pesoTotalEl.value = sumPeso.toFixed(2) + ' Kg';
    if (valorTotalEl) valorTotalEl.value = 'R$ ' + sumValor.toLocaleString('pt-BR', {minimumFractionDigits: 2});
}

// ⚠️ ADIÇÃO DO CONTEXTO DE EDIÇÃO PARA COMUNICAÇÃO COM O PLANEJAMENTO
window.handleSaveViagem = async function() {
    const editId = document.getElementById('mv-id-doc').value.trim();
    if (!editId) { notify("ID da Viagem é obrigatório.", "error"); return; }
    
    let paradasData = [];
    let blocos = document.getElementById('container-paradas').children;
    let sumPeso = 0;
    let sumValor = 0;

    for (let b of blocos) {
        let p = {
            cliente: b.querySelector('.parada-cliente').value.trim(),
            cidade: b.querySelector('.parada-cidade').value.trim(),
            estado: b.querySelector('.parada-uf').value.trim().toUpperCase(),
            endereco: b.querySelector('.parada-endereco').value.trim(),
            lat: b.querySelector('.parada-lat').value.trim(),
            lng: b.querySelector('.parada-lng').value.trim(),
            cargas: []
        };
        let nfRows = b.querySelectorAll('.nf-row');
        for (let r of nfRows) {
            let valNF = r.querySelector('.inp-valor').value;
            let numValor = valNF ? parseFloat(valNF.replace('R$ ','').replace(/\./g,'').replace(',','.')) : 0;
            let numPeso = parseFloat(r.querySelector('.inp-qtd').value) || 0;
            sumPeso += numPeso;
            sumValor += numValor;
            p.cargas.push({
                nf: r.querySelector('.inp-nf').value.trim(),
                ped: r.querySelector('.inp-ped').value.trim(),
                qtd: numPeso,
                valor: numValor
            });
        }
        paradasData.push(p);
    }

    const payload = {
        id_doc: editId,
        transportadora: document.getElementById('mv-transp').value,
        placa: document.getElementById('mv-placa').value.trim(),
        motorista: document.getElementById('mv-motorista').value.trim(),
        paradas: paradasData,
        pesoTotal: sumPeso,
        valorTotalStr: sumValor.toLocaleString('pt-BR', {minimumFractionDigits: 2}),
        dataCriacao: new Date().toISOString()
    };

    // 🟢 MÁGICA DO ROTEIRIZADOR: Se editou pelo Planejamento, salva em inbound_oe e sai!
    if (window.contextoEdicaoAtual === 'ordens_embarque_inbound') {
        await db.collection('ordens_embarque_inbound').doc(editId).update({
            paradas: payload.paradas,
            pesoTotal: payload.pesoTotal,
            valorTotalStr: payload.valorTotalStr
        });
        notify("O.E. (Rascunho) atualizada com sucesso!", "success");
        window.contextoEdicaoAtual = null;
        fecharModalNovaViagem();
        if (typeof window.renderOrdensEmbarque === 'function') {
            window.renderOrdensEmbarque(document.getElementById('workspace'));
        }
        return;
    }

    try {
        const viagens = await StorageManager.getViagens();
        const v = viagens.find(x => x.id_doc === editId);
        if (v) {
            await StorageManager.updateViagem(editId, payload);
            notify("Viagem atualizada com sucesso!", "success");
        } else {
            payload.status = payload.transportadora ? 'FRETE CAPTADO' : 'OE DISPONÍVEL';
            payload.statusTracking = payload.status;
            await StorageManager.saveViagem(payload);
            notify("Viagem gerada com sucesso no mural!", "success");
        }
        fecharModalNovaViagem();
        renderViagens(document.getElementById('workspace'));
    } catch(e) {
        console.error(e);
        notify("Erro ao salvar viagem.", "error");
    }
}

window.editarViagemCompleta = async function(id) {
    const viagens = await StorageManager.getViagens();
    const v = viagens.find(x => x.id_doc === id);
    if (!v) return;

    document.getElementById('mv-id-doc').value = v.id_doc;
    document.getElementById('mv-transp').value = v.transportadora || '';
    document.getElementById('mv-placa').value = v.placa || '';
    document.getElementById('mv-motorista').value = v.motorista || '';

    document.getElementById('container-paradas').innerHTML = '';
    contadorParadas = 0;
    if (v.paradas && v.paradas.length > 0) {
        v.paradas.forEach(p => {
            adicionarNovaParadaUI();
            const idParada = `parada-${contadorParadas - 1}`;
            document.getElementById(`cli-${idParada}`).value = p.cliente || '';
            document.getElementById(`end-${idParada}`).value = p.endereco || '';
            document.getElementById(`cid-${idParada}`).value = p.cidade || '';
            document.getElementById(`uf-${idParada}`).value = p.estado || '';
            document.getElementById(`lat-${idParada}`).value = p.lat || '';
            document.getElementById(`lng-${idParada}`).value = p.lng || '';
            
            document.getElementById(`nfs-${idParada}`).innerHTML = '';
            if (p.cargas && p.cargas.length > 0) {
                p.cargas.forEach(c => {
                    adicionarNFUI(idParada);
                    const nfRows = document.getElementById(`nfs-${idParada}`).querySelectorAll('.nf-row');
                    const lastRow = nfRows[nfRows.length - 1];
                    lastRow.querySelector('.inp-nf').value = c.nf || '';
                    lastRow.querySelector('.inp-ped').value = c.ped || '';
                    lastRow.querySelector('.inp-qtd').value = c.qtd || '';
                    let vInp = lastRow.querySelector('.inp-valor');
                    vInp.value = c.valor || '';
                    if(c.valor) window.maskCurrencyBRL(vInp);
                });
            } else {
                adicionarNFUI(idParada);
            }
        });
    } else {
        adicionarNovaParadaUI();
    }
    
    document.getElementById('modal-viagem-backdrop').style.display = 'block';
    document.getElementById('modal-nova-viagem').style.display = 'flex';
}

window.fecharModalNovaViagem = function() {
    document.getElementById('modal-viagem-backdrop').style.display = 'none';
    document.getElementById('modal-nova-viagem').style.display = 'none';
}

window.excluirViagemCompleta = async function(id_doc) {
    if(!confirm("Atenção! Deseja cancelar/excluir este frete?")) return;
    await StorageManager.updateViagem(id_doc, { status: 'CANCELADA', statusTracking: 'CANCELADA' });
    notify("Frete cancelado com sucesso.", "success");
    renderViagens(document.getElementById('workspace'));
}

window.editarOEOutbound = async function(id_doc) {
     let snap = await db.collection('viagens').doc(id_doc).get();
     if(!snap.exists) return;
     let v = snap.data();
     
     if(v.statusTracking !== 'OE DISPONÍVEL') {
         if(!confirm("⚠️ MUDANÇA DE ESCOPO: Esta OE já foi captada. Qualquer alteração derrubará a transportadora, zerará o SLA de 36h e a devolverá ao painel DISPONÍVEL. Confirma?")) return;
     }
     
     // Carrega os dados originais aninhados para não quebrar a tela de edição
     window.outboundCurrentItems = v.dadosOriginaisOE || v.paradas || v.destinos || [];
     window.idEdicaoOutbound = id_doc; 
     
     abrirModalNovaOE();
     atualizarTabelaItensOutbound(); 
}

window.abrirModalNovaOE = function() {
    let modal = document.getElementById('modal-nova-oe');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-nova-oe';
        modal.style.cssText = "display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:var(--bg-asfalto); padding:20px; border-radius:8px; border:1px solid var(--eletra-aqua); z-index:9999; width:95%; max-width:950px; box-shadow: 0 10px 30px rgba(0,0,0,0.8); max-height: 90vh; overflow-y: auto;";
        document.body.appendChild(modal);
    }
    
    modal.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; border-bottom:1px solid #333; padding-bottom:10px;">
            <h3 style="color:var(--eletra-aqua);"><i class="fa-solid fa-box-open"></i> Nova OE (Agrupamento por Destino)</h3>
            <button onclick="fecharModalNovaOE()" style="background:none; border:none; color:white; cursor:pointer; font-size:1.2rem;"><i class="fa-solid fa-times"></i></button>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
            <fieldset class="prop-group" style="border-color:#333; padding:15px;">
                <legend style="color:var(--eletra-aqua);">1. Dados do Cliente (Autocomplete)</legend>
                <div class="form-row"><label>Razão Social*:</label><input type="text" id="out-cliente" list="lista-clientes-nome" oninput="autoFillCliente(this, 'nome')"></div>
                <div class="form-row"><label>CNPJ Cliente*:</label><input type="text" id="out-cnpj" list="lista-clientes-cnpj" oninput="autoFillCliente(this, 'cnpj')"></div>
                <div class="form-row"><label>Nome Fantasia:</label><input type="text" id="out-fantasia" list="lista-clientes-fantasia" oninput="autoFillCliente(this, 'fantasia')"></div>
            </fieldset>

            <fieldset class="prop-group" style="border-color:#333; padding:15px;">
                <legend style="color:var(--eletra-aqua);">2. Local de Entrega</legend>
                <div class="form-row"><label>CEP*:</label><input type="text" id="out-cep" onblur="buscarCEP(this.value)" placeholder="00000-000"></div>
                <div class="form-row"><label>Endereço de Entrega*:</label><input type="text" id="out-endereco" placeholder="Rua, Número, Bairro..."></div>
                <div class="form-row"><label>Cidade/UF*:</label><input type="text" id="out-cidade" placeholder="Ex: São Paulo - SP"></div>
            </fieldset>
        </div>
        
        <fieldset class="prop-group" style="border-color:#333; padding:15px; margin-top:15px;">
            <legend style="color:var(--eletra-aqua);">3. Notas Fiscais e Pedidos (PO)</legend>
            <div id="container-nfs"></div>
            <button class="mark-btn action" onclick="adicionarLinhaNF()" style="margin-top:10px; border-color:var(--eletra-orange); color:var(--eletra-orange);"><i class="fa-solid fa-plus"></i> Inserir Novo Documento</button>
        </fieldset>

        <div class="form-row" style="margin-top:10px;">
            <label>Observações do Destino:</label>
            <input type="text" id="out-obs" placeholder="Ex: Descarga agendada...">
        </div>
        
        <div style="display:flex; justify-content:flex-end; margin-top:15px;">
            <button class="mark-btn action apply" onclick="adicionarDestinoCarga()"><i class="fa-solid fa-arrow-down"></i> ADICIONAR DESTINO À ROTA</button>
        </div>

        <fieldset class="prop-group" style="margin-top: 20px; border-color: #333;">
            <legend>Resumo da Rota</legend>
            <div style="overflow-x:auto; max-height: 200px;">
                <table class="data-table">
                    <thead><tr><th>Cliente</th><th>Cidade</th><th>Docs</th><th>Peso/Paletes</th><th>Ações</th></tr></thead>
                    <tbody id="tbody-out-itens"><tr><td colspan="5" style="text-align:center;">Aguardando inserção...</td></tr></tbody>
                </table>
            </div>
        </fieldset>

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
            <button class="mark-btn action" onclick="fecharModalNovaOE()">CANCELAR</button>
            <button class="mark-btn action apply" style="border-color:#00D4FF; color:#00D4FF;" onclick="salvarNovaOEV2()"><i class="fa-solid fa-check-double"></i> DISPONIBILIZAR OE</button>
        </div>
    `;
    
    window.outboundCurrentItems = [];
    document.getElementById('container-nfs').innerHTML = '';
    adicionarLinhaNF(); 

    // CACHE INTELIGENTE: Só consulta o Firebase se a lista não existir, impedindo travamentos
    if (window.clientesBaseData.length === 0) {
        carregarDropdownClientes(); 
    }
    let backdrop = document.getElementById('modal-backdrop');
    if(backdrop) backdrop.style.display = 'block';
    modal.style.display = 'block';
}

window.adicionarLinhaNF = function() {
    let container = document.getElementById('container-nfs');
    let div = document.createElement('div');
    div.className = 'nf-row';
    div.style.cssText = "display:grid; grid-template-columns: 1.5fr 1.5fr 1.2fr 1fr 1fr auto; gap:10px; margin-bottom:10px; background:#1A1D21; padding:10px; border:1px solid #333; border-radius:4px; align-items: end;";
    div.innerHTML = `
        <div><label style="font-size:0.75rem; color:#aaa;">Pedido (PO)*</label><input type="text" class="nf-po" style="width:100%;"></div>
        <div><label style="font-size:0.75rem; color:#aaa;">Nota Fiscal</label><input type="text" class="nf-num" placeholder="Opcional" style="width:100%;"></div>
        <div><label style="font-size:0.75rem; color:#aaa;">Valor NF (R$)</label><input type="text" class="nf-valor" oninput="maskCurrency(this)" placeholder="R$ 0,00" style="width:100%;"></div>
        <div><label style="font-size:0.75rem; color:#aaa;">Peso (Kg)</label><input type="number" class="nf-peso" placeholder="0.00" style="width:100%;"></div>
        <div><label style="font-size:0.75rem; color:#aaa;">Paletes</label><input type="number" class="nf-paletes" placeholder="0" style="width:100%;"></div>
        <div><button onclick="if(document.querySelectorAll('.nf-row').length > 1) this.parentElement.parentElement.remove()" style="background:none; color:#FF3131; border:none; cursor:pointer;"><i class="fa-solid fa-trash"></i></button></div>
    `;
    container.appendChild(div);
}

window.salvarNovaOEV2 = async function() {
    if(window.outboundCurrentItems.length === 0) return notify("Adicione um destino.", "error");
    let paradasCompativeis = window.outboundCurrentItems.map(dest => {
        return {
            cliente: dest.cliente,
            cidade: dest.cidade,
            endereco: dest.endereco,
            peso: dest.documentos ? dest.documentos.reduce((acc, curr) => acc + curr.peso, 0) : (parseFloat(dest.peso) || 0),
            volume: dest.documentos ? dest.documentos.reduce((acc, curr) => acc + curr.paletes, 0) : (parseInt(dest.volume) || 0),
            pedido: dest.documentos ? dest.documentos.map(d => d.po).join(' | ') : (dest.pedido || ''),
            nf: dest.documentos ? dest.documentos.map(d => d.nf).join(' | ') : (dest.nf || ''),
            obs: dest.obs || '',
            status: dest.status || 'AGUARDANDO' 
        };
    });

    if (window.idEdicaoOutbound) {
        await db.collection('viagens').doc(window.idEdicaoOutbound).update({
            statusTracking: 'OE DISPONÍVEL',
            transportadora: firebase.firestore.FieldValue.delete(),
            transportadoraCNPJ: firebase.firestore.FieldValue.delete(),
            dataAceite: firebase.firestore.FieldValue.delete(),
            placa: firebase.firestore.FieldValue.delete(),
            motorista: firebase.firestore.FieldValue.delete(),
            dataColetaAgendada: firebase.firestore.FieldValue.delete(),
            horaColetaAgendada: firebase.firestore.FieldValue.delete(),
            paradas: paradasCompativeis,
            destinos: paradasCompativeis,
            dadosOriginaisOE: window.outboundCurrentItems, // Salva a estrutura completa
            dataUltimaEdicao: new Date().toISOString()
        });
        if (typeof StorageManager !== 'undefined') StorageManager.logAction("ESCOPO ALTERADO", `OE modificada e retornou para Captação.`);
        notify("Mudança de Escopo Concluída! O SLA foi resetado.", "success");
        window.idEdicaoOutbound = null;
    } else {
        // CRIAÇÃO NORMAL:
        await db.collection('viagens').add({
            statusTracking: 'OE DISPONÍVEL',
            fluxo: 'OUTBOUND',
            dataCriacao: new Date().toISOString(),
            criadoPor: CURRENT_USER ? CURRENT_USER.name : 'Sistema',
            paradas: paradasCompativeis, 
            destinos: paradasCompativeis,
            dadosOriginaisOE: window.outboundCurrentItems // Salva a estrutura completa
        });
        notify("OE Disponibilizada!", "success");
    }
    
    fecharModalNovaOE();
    if (document.getElementById('workspace')) {
        if(document.getElementById('workspace').innerHTML.includes('Monitor Logístico')) {
            if(typeof renderMonitor === 'function') renderMonitor(document.getElementById('workspace'));
        } else if(typeof renderViagens === 'function') {
            renderViagens(document.getElementById('workspace'));
        }
    }
}

window.fecharModalNovaOE = function() {
    document.getElementById('modal-nova-oe').style.display = 'none';
    document.getElementById('modal-backdrop').style.display = 'none';
}

window.atribuirTransportadora = async function(id) {
    await editarViagemCompleta(id);
    document.getElementById('mv-transp').parentElement.style.display = 'block';
    document.getElementById('mv-placa').parentElement.style.display = 'none';
    document.getElementById('mv-motorista').parentElement.style.display = 'none';
}

window.tentarLargada = async function(id_doc, isPronta) {
    if (!isPronta) {
        // A Barreira Logística do Cenário A
        notify("É necessário informar o Veículo e Motorista para iniciar a viagem. Preencha os dados e salve.", "error");
        editarViagemCompleta(id_doc);
        return;
    }
    const docSnap = await db.collection('viagens').doc(id_doc).get();
    const v = docSnap.data();
    
    // COMPLIANCE CHECK
    const errosComp = await window.validateDocumentacaoEmDia(v.transportadora, v.placa, v.motorista);
    if (errosComp.length > 0) {
        alert("BLOQUEIO DE COMPLIANCE (Documentação Irregular):\n\nA viagem não pode ser despachada devido a pendências:\n\n- " + errosComp.join('\n- '));
        return;
    }
    if (confirm("Iniciando Operação (LARGADA). Confirmar despacho da carga?")) {
        // Cenário B - Libera a viagem
        const res = await StorageManager.updateViagemStatus(id_doc, 'EM TRÂNSITO');
        if (res.success) {
            notify("Viagem iniciada com sucesso! A partir de agora, não poderá ser editada.", "success");
            renderViagens(document.getElementById('workspace')); // A tabela recarrega já travando os botões
        } else {
            notify("Erro ao iniciar viagem.", "error");
        }
    }
}

window.excluirViagemCompleta = async function(id_doc) {
    if(confirm("ATENÇÃO: Deseja excluir este romaneio? Esta ação não pode ser desfeita.")) {
        await db.collection('viagens').doc(id_doc).delete();
        notify("Romaneio excluído.", "info");
        renderViagens(document.getElementById('workspace'));
    }
}

window.fecharModalAgendamentoOutbound = function() {
    let backdrop = document.getElementById('modal-backdrop');
    if (backdrop) backdrop.style.display = 'none';
    let modal = document.getElementById('modal-agendamento-outbound');
    if (modal) modal.style.display = 'none';
}

window.salvarAgendamentoOutboundSLA = async function() {
    const id_doc = document.getElementById('ag-out-id-doc').value;
    const dataColeta = document.getElementById('ag-out-data').value;
    const horaColeta = document.getElementById('ag-out-hora').value;
    const placa = document.getElementById('ag-out-placa').value.trim().toUpperCase();
    const motorista = document.getElementById('ag-out-motorista').value.trim();

    if (!dataColeta || !horaColeta || !placa || !motorista) {
        notify("Todos os campos do veículo e agendamento são obrigatórios.", "error");
        return;
    }

    if (!confirm("Confirmar alocação? O SLA será recalculado para o teto de 24h após o horário do agendamento.")) return;

    // A MÁGICA: Gera a data agendada e soma 24 horas exatas
    const dataAgendada = new Date(`${dataColeta}T${horaColeta}:00`);
    const novoDeadline = new Date(dataAgendada.getTime() + (24 * 60 * 60 * 1000));
    const agoraISO = new Date().toISOString();

    let updates = {
        placa: placa,
        motorista: motorista,
        dataColetaAgendada: dataColeta,
        horaColetaAgendada: horaColeta,
        statusTracking: 'PRONTO PARA INÍCIO',
        dataAgendamentoOutbound: agoraISO,
        deadlineComparecimento: novoDeadline.toISOString(), // Substitui o teto cego pelo teto preciso
        historico: firebase.firestore.FieldValue.arrayUnion({
            data: agoraISO,
            usuario: window.CURRENT_USER.name,
            evento: `Veículo ${placa} agendado para ${dataColeta} ${horaColeta}. SLA cego anulado. Novo Deadline Operacional cravado em 24h.`
        })
    };

    try {
        await db.collection('viagens').doc(id_doc).update(updates);
        notify("Veículo alocado! O SLA dinâmico está a contar.", "success");
        
        fecharModalAgendamentoOutbound();
        if(typeof carregarPainelSLAOutbound === 'function') carregarPainelSLAOutbound();
        renderViagens(document.getElementById('workspace'));
    } catch(e) {
        notify("Erro ao registrar agendamento e SLA.", "error");
    }
}

window.captarFreteOE = async function(idDoc) {
    if(!confirm("Tem certeza que deseja CAPTAR esta carga? O SLA base de 36h começará a contar agora!")) return;
    
    let uDoc = await db.collection('usuarios').doc(CURRENT_USER.id).get();
    let cnpj = uDoc.exists ? uDoc.data().cnpjVinculado : '';
    
    const agora = new Date();
    const deadline = new Date(agora.getTime() + (36 * 60 * 60 * 1000)).toISOString();

    let updates = {
        transportadora: CURRENT_USER.nomeEmpresa || CURRENT_USER.name,
        transportadoraCNPJ: cnpj,
        statusTracking: 'FRETE CAPTADO',
        dataAceite: agora.toISOString(),
        deadlineComparecimento: deadline // Gravação do Teto Cego Spot
    };
    
    try {
        await db.collection('viagens').doc(idDoc).update(updates);
        StorageManager.logAction("CAPTAÇÃO", `Transportadora aceitou a carga. Cronômetro 36h iniciado.`);
        notify("Frete captado! Realize o Agendamento Outbound para apontar a sua frota.", "success");
        renderViagens(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao captar frete.", "error"); }
}

window.fecharModalViagem = function() {
    document.getElementById('modal-viagem-backdrop').style.display = 'none';
    document.getElementById('modal-nova-viagem').style.display = 'none';
}

// Gatilhos para o Módulo de Cadastros
window.verificarCadastro = function(tipo, valor) {
    if(!valor || valor.trim() === '') return;
    // Aqui aciona-se silenciosamente o Pop-up de Cadastros caso o valor não exista no Firebase.
    // Como a integração depende da sua rotina de Cadastros, deixamos o Hook preparado.
    console.log(`Verificando existência de ${tipo}: ${valor}... Se não existir, abrir modal de cadastro.`);
}

window.autofillClienteEnderecos = function(inputClienteId, idCidade, idEstado) {
    const nomeCliente = document.getElementById(inputClienteId).value;
    // Simulação do Autofill (Na versão real, faz fetch em db.collection('clientes'))
    if(nomeCliente.toUpperCase().includes('ENERGISA')) {
        document.getElementById(idEstado).value = 'AC';
        document.getElementById(idCidade).value = 'Rio Branco';
    }
}

window.salvarViagemCompleta = async function() {
    const idDoc = document.getElementById('mv-id-doc').value;
    const transpElement = document.getElementById('mv-transp');
    const placaVal = document.getElementById('mv-placa') ? document.getElementById('mv-placa').value.trim() : '';
    const motoristaVal = document.getElementById('mv-motorista') ? document.getElementById('mv-motorista').value.trim() : '';
    
    let viagem = {
        dataCriacao: new Date().toISOString(),
        criadoPor: CURRENT_USER ? CURRENT_USER.name : 'Sistema',
        paradas: []
    };

    const paradasBlocks = document.querySelectorAll('.parada-block');
    paradasBlocks.forEach(pBlock => {
        const idParada = pBlock.id;
        const cli = document.getElementById(`cli-${idParada}`).value.trim();
        const end = document.getElementById(`end-${idParada}`).value.trim();
        const cid = document.getElementById(`cid-${idParada}`).value.trim();
        const uf = document.getElementById(`uf-${idParada}`).value.trim();
        const lat = document.getElementById(`lat-${idParada}`).value || null;
        const lng = document.getElementById(`lng-${idParada}`).value || null;
        
        let paradaObj = { cliente: cli, endereco: end, cidade: cid, estado: uf, lat: lat, lng: lng, cargas: [] };
        
        const nfRows = pBlock.querySelectorAll('.nf-row');
        nfRows.forEach(row => {
            let nfVal = row.querySelector('.inp-nf').value.trim();
            if(nfVal) {
                paradaObj.cargas.push({
                    nf: nfVal, ped: row.querySelector('.inp-ped').value.trim(),
                    qtd: row.querySelector('.inp-qtd').value.trim(), valor: row.querySelector('.inp-valor').value.trim()
                });
            }
        });
        if(paradaObj.cliente && paradaObj.cargas.length > 0) viagem.paradas.push(paradaObj);
    });

    if(viagem.paradas.length === 0) { notify("Adicione ao menos um destino e uma NF.", "error"); return; }

    try {
        if (idDoc) {
            // Vê se a transportadora está apontando o veículo (os campos estão visíveis)
            const isAgendamento = transpElement && transpElement.parentElement.parentElement.style.display !== 'none';
            
            if (isAgendamento) {
                if (!placaVal || !motoristaVal) { notify("Placa e Motorista são obrigatórios.", "error"); return; }
                await db.collection('viagens').doc(idDoc).update({
                    placa: placaVal, motorista: motoristaVal, statusTracking: 'PRONTO PARA INÍCIO'
                });
                StorageManager.logAction("AGENDAMENTO", `Frota alocada: ${placaVal}`);
                notify("Agendamento concluído! Veículo liberado para a Doca.", "success");
            } else {
                let updates = {
                    paradas: viagem.paradas, statusTracking: 'OE DISPONÍVEL',
                    transportadora: '', transportadoraCNPJ: '', placa: '', motorista: '', dataAceite: null 
                };
                await db.collection('viagens').doc(idDoc).update(updates);
                StorageManager.logAction("OE", `Escopo alterado. OE retornou para DISPONÍVEL no Mural.`);
                notify("Escopo atualizado e OE reiniciada!", "success");
            }
        } else {
            viagem.statusTracking = 'OE DISPONÍVEL';
            viagem.transportadora = ''; viagem.transportadoraCNPJ = ''; viagem.placa = ''; viagem.motorista = '';
            await db.collection('viagens').add(viagem);
            StorageManager.logAction("OE", `Carga manual publicada no mural.`);
            notify("Ordem de Embarque criada e publicada no Mural!", "success");
        }
        fecharModalViagem();
        
        // Redirecionamento dinâmico baseado no perfil
        if (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1) {
            if(typeof carregarFrotaOutbound === 'function') carregarFrotaOutbound();
        } else {
            renderOrdensEmbarque(document.getElementById('workspace'));
        }
    } catch(e) { notify("Erro ao salvar operação.", "error"); }
}

window.geolocateParada = async function(idParada) {
    const end = document.getElementById(`end-${idParada}`).value;
    const cid = document.getElementById(`cid-${idParada}`).value;
    const uf = document.getElementById(`uf-${idParada}`).value;
    if(end && cid && uf) {
        const query = `${end}, ${cid}, ${uf}`;
        const coord = await window.getLatLngFromAddress(query);
        if(coord) {
            document.getElementById(`lat-${idParada}`).value = coord.lat;
            document.getElementById(`lng-${idParada}`).value = coord.lng;
        }
    }
}

/* =========================================================
   MÓDULO DE NEGOCIAÇÃO (PROCUREMENT) & ALOCAÇÃO ON-THE-FLY
   ========================================================= */

// 1. TERCEIRO: Modal de Envio de Proposta
window.abrirModalPropostaFrete = async function(id_doc, oe, tipoOperacao = 'INBOUND') {
    // BUSCA VALOR TARGET NO BANCO
    let valorTarget = 0;
    try {
        const snapOE = await db.collection('viagens').doc(id_doc).get();
        const oeData = snapOE.data();
        const ufDestino = (oeData.paradas && oeData.paradas.length > 0) ? oeData.paradas[oeData.paradas.length - 1].estado : '';
        
        // Busca tabela marcada como isTarget para essa UF de destino (Considerei origem CE padrão)
        const snapTarget = await db.collection('tabelas_frete')
            .where('isTarget', '==', true)
            .where('destino', '==', ufDestino).get();
        
        if(!snapTarget.empty) {
            const tab = snapTarget.docs[0].data();
            // Pega o valor da Carreta como exemplo de Target padrão
            valorTarget = tab.matriz ? tab.matriz['CARRETA'] : 0;
        }
    } catch(e) { console.error("Erro ao buscar target:", e); }

    const htmlModal = `
        <div id="modal-proposta-backdrop" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.8); z-index:9998;"></div>
        <div id="modal-proposta" style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:450px; background:var(--bg-asfalto); border:1px solid #39FF14; border-radius:8px; z-index:9999; flex-direction:column; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
            <div style="padding:20px; border-bottom:1px solid #333; display:flex; justify-content:space-between; align-items:center; background:#111;">
                <h3 style="color:#39FF14;"><i class="fa-solid fa-hand-holding-dollar"></i> Proposta de Frete</h3>
                <button onclick="document.getElementById('modal-proposta-backdrop').remove(); document.getElementById('modal-proposta').remove();" style="background:none; border:none; color:white; font-size:1.5rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div style="padding:20px; display:flex; flex-direction:column; gap:15px;">
                <div style="background:rgba(0,0,0,0.3); padding:15px; border-radius:4px; border-left:3px solid var(--eletra-aqua);">
                    <p style="font-size:0.8rem; color:#aaa; margin-bottom:5px;">Referência Logística:</p>
                    <strong style="color:white; font-size:1.1rem;">OE: ${oe}</strong>
                    <p style="font-size:0.85rem; color:var(--eletra-orange); margin-top:5px;">
                        Target Sugerido: ${valorTarget > 0 ? 'R$ ' + valorTarget.toLocaleString('pt-BR', {minimumFractionDigits:2}) : 'Sob consulta (Spot)'}
                    </p>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:15px;">
                    <div class="form-row-col">
                        <label style="color:#39FF14;">Sua Oferta (R$)*</label>
                        <input type="text" id="prop-valor" placeholder="R$ 0,00" oninput="window.maskCurrencyBRL(this)" style="background:#0B0E11; border:1px solid #333; color:#39FF14; font-weight:bold; font-size:1.1rem; padding:10px;">
                    </div>
                    <div class="form-row-col" style="display: ${tipoOperacao === 'OUTBOUND' ? 'block' : 'none'};">
                        <label>Prazo / SLA (Dias)*</label>
                        <input type="number" id="prop-sla" placeholder="Ex: 2" style="background:#0B0E11; border:1px solid #333; color:white; padding:10px; font-size:1.1rem;">
                    </div>
                </div>
                <div class="form-row-col" style="margin-top:10px;">
                    <label style="color:var(--eletra-aqua);">Data Prevista para Coleta*</label>
                    <input type="date" id="prop-data-coleta" style="background:#0B0E11; border:1px solid #333; color:white; padding:10px; font-size:1.1rem; width:100%;">
                </div>
                <div class="form-row-col">
                    <label>Condições / Observações</label>
                    <textarea id="prop-obs" rows="2" placeholder="Descreva as condições..." style="background:#0B0E11; border:1px solid #333; color:white; padding:10px; resize:none;"></textarea>
                </div>
            <button class="mark-btn action apply" style="border-color:#39FF14; color:#39FF14; padding:15px; font-size:1.1rem; margin-top:10px;" onclick="submeterProposta('${id_doc}', '${oe}', '${tipoOperacao}')"><i class="fa-solid fa-paper-plane"></i> ENVIAR PROPOSTA</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', htmlModal);
}

window.submeterProposta = async function(id_doc, oe, tipoOperacao = 'INBOUND') {
    const valorRaw = document.getElementById('prop-valor').value;
    const valor = window.unmaskCurrencyBRL ? window.unmaskCurrencyBRL(valorRaw) : parseFloat(valorRaw.replace(/\D/g,''))/100;
    const sla = tipoOperacao === 'OUTBOUND' ? parseInt(document.getElementById('prop-sla').value) : 0;
    const dataColeta = document.getElementById('prop-data-coleta').value;
    const obs = document.getElementById('prop-obs').value.trim();
    
    if (!valor || valor <= 0) { notify("Insira um valor financeiro válido.", "error"); return; }
    if (tipoOperacao === 'OUTBOUND' && (!sla || sla <= 0)) { notify("Insira o SLA em dias.", "error"); return; }
    if (!dataColeta) { notify("Insira a data prevista para coleta.", "error"); return; }
    
    document.getElementById('modal-proposta').innerHTML = '<div style="padding:40px; text-align:center; color:white;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Enviando proposta segura...</div>';

    try {
        // Busca a rodada atual do banco para rastreabilidade
        const oeDoc = await db.collection('viagens').doc(id_doc).get();
        const rodadaAtual = oeDoc.exists ? (oeDoc.data().rodadaAtual || 1) : 1;

        const lance = {
            viagemId: id_doc, oe: oe,
            transpId: CURRENT_USER.id,
            transportadoraNome: CURRENT_USER.nomeEmpresa || CURRENT_USER.name,
            transportadoraCnpj: String(CURRENT_USER.cnpjVinculado || "").replace(/\D/g, ''),
            valorR$: valor, slaDias: sla, dataColeta: dataColeta, observacao: obs,
            dataLance: new Date().toISOString(),
            status: 'AGUARDANDO',
            rodada: rodadaAtual
        };

        const res = await StorageManager.saveBidLance(lance);
        if (res.success) {
            notify("Sua proposta foi registrada no histórico de negociação!", "success");
            document.getElementById('modal-proposta-backdrop').remove();
            document.getElementById('modal-proposta').remove();
            renderViagens(document.getElementById('workspace'));
        }
    } catch(e) {
        console.error(e);
        notify("Erro ao submeter proposta.", "error");
    }
}

// 2. ELETRA: Sala de Negociação (Auditoria de Lances)
window.abrirSalaNegociacao = async function(id_doc) {
    const backdrop = `<div id="modal-sala-backdrop" style="position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.8); z-index:9998;"></div>`;
    const modalBase = `<div id="modal-sala" style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:600px; background:var(--bg-asfalto); border:1px solid #00D4FF; border-radius:8px; z-index:9999; flex-direction:column; box-shadow: 0 10px 30px rgba(0,0,0,0.9);"><div style="padding:40px; text-align:center; color:white;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Buscando propostas em tempo real...</div></div>`;
    document.body.insertAdjacentHTML('beforeend', backdrop + modalBase);
    
    const modal = document.getElementById('modal-sala');
    try {
        const snap = await db.collection('bid_lances').where('viagemId', '==', id_doc).get();
        let lances = snap.docs.map(d => ({ id_lance: d.id, ...d.data() }));
        
        // Ranqueamento visual (Menor Preço)
        lances.sort((a, b) => a.valorR$ - b.valorR$);
        const rodadaGeral = lances.length > 0 ? Math.max(...lances.map(l => l.rodada || 1)) : 1;
        
        let lancesHtml = lances.length === 0 ? '<div style="color:#aaa; text-align:center; padding:20px;">Nenhuma proposta recebida até o momento.</div>' : lances.map((l, i) => `
            <div style="background:#111; padding:15px; border-radius:6px; border-left:4px solid ${l.status === 'AGUARDANDO' ? '#00D4FF' : '#444'}; margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div>
                        <strong style="color:white;">${l.transportadoraNome}</strong> 
                        <span style="font-size:0.7rem; color:#888;">(Rodada ${l.rodada || 1})</span><br>
                    <span style="font-size:0.8rem; color:#ccc;">${l.slaDias > 0 ? `SLA: ${l.slaDias} dias | ` : ''}Coleta: ${l.dataColeta ? l.dataColeta.split('-').reverse().join('/') : 'N/A'} | Status: ${l.status}</span>
                    </div>
                    <div style="text-align:right;">
                        <strong style="color:#39FF14; font-size:1.1rem;">R$ ${l.valorR$.toLocaleString('pt-BR', {minimumFractionDigits:2})}</strong>
                    </div>
                </div>
                
                <div style="margin-top:10px; display:flex; gap:10px; justify-content:flex-end;">
                    ${l.status === 'AGUARDANDO' ? `
                        <button class="mark-btn" style="border-color:var(--eletra-orange); color:var(--eletra-orange); font-size:0.65rem; padding:3px 6px;" 
                                onclick="solicitarMelhoriaLance('${l.id_lance}', '${id_doc}', '${l.transportadoraCnpj}')">
                            <i class="fa-solid fa-rotate-right"></i> SOLICITAR MELHORIA
                        </button>
                        <button class="mark-btn apply" style="border-color:#39FF14; color:#39FF14; font-size:0.65rem; padding:3px 6px;" 
                                onclick="adjudicarLance('${id_doc}', '${l.id_lance}', '${l.transportadoraNome}', '${l.transportadoraCnpj}', ${l.valorR$})">
                            <i class="fa-solid fa-gavel"></i> BATER MARTELO
                        </button>
                    ` : `<span style="font-size:0.7rem; color:#666;">Lance ${l.status}</span>`}
                </div>
            </div>
        `).join('');
        
        modal.innerHTML = `
            <div style="padding:20px; border-bottom:1px solid #333; display:flex; justify-content:space-between; align-items:center; background:#1A1D21;">
                <h3 style="color:#00D4FF;"><i class="fa-solid fa-users-viewfinder"></i> Sala de Negociação - (Rodada Max: ${rodadaGeral})</h3>
                <button onclick="document.getElementById('modal-sala-backdrop').remove(); document.getElementById('modal-sala').remove();" style="background:none; border:none; color:white; font-size:1.5rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div style="padding:20px; max-height:400px; overflow-y:auto; background:#0B0E11;">
                ${lancesHtml}
            </div>
        `;
    } catch(e) {
        modal.innerHTML = `<div style="padding:20px; color:#FF3131; text-align:center;">Erro ao carregar lances.</div>`;
    }
}

window.solicitarMelhoriaLance = async function(id_lance, id_viagem, cnpjAlvo) {
    if(!confirm("Solicitar contraproposta desta transportadora? O lance atual será arquivado e ela poderá enviar um novo valor.")) return;

    try {
        // Arquiva o lance atual (Agora permitido pela nova Regra do Firebase)
        await db.collection('bid_lances').doc(id_lance).update({ 
            status: 'SUPERADO',
            dataEncerramento: new Date().toISOString()
        });

        // Atualiza a rodada na Viagem (Trava defensiva adicionada: vDoc.exists)
        const vDoc = await db.collection('viagens').doc(id_viagem).get();
        const rodadaAtual = vDoc.exists ? (vDoc.data().rodadaAtual || 1) : 1;
        
        await db.collection('viagens').doc(id_viagem).update({ rodadaAtual: rodadaAtual + 1 });

        if(typeof window.dispatchSmartNotification === 'function') {
            window.dispatchSmartNotification(`Eletra solicita melhoria de preço na OE ${id_viagem}. Envie sua nova proposta!`, 'info', 'MURAL');
        }

        notify("Solicitação enviada. Mural liberado para novo lance deste transportador.", "success");
        document.getElementById('modal-sala-backdrop').remove();
        document.getElementById('modal-sala').remove();
        renderViagens(document.getElementById('workspace'));
    } catch(e) {
        console.error("Erro na transação:", e);
        notify("Erro ao solicitar melhoria. Verifique permissões.", "error");
    }
}

// 3. ELETRA: A Adjudicação e Motivo de Escolha
window.adjudicarLance = async function(viagemId, lanceVencedorId, transpNome, transpCnpj, valorFechado) {
    const htmlJustificativa = `
        <div id="modal-justificativa" style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:400px; background:#1A1D21; border:1px solid var(--eletra-orange); border-radius:8px; z-index:10000; padding:20px; box-shadow:0 10px 30px rgba(0,0,0,0.9);">
            <h4 style="color:var(--eletra-orange); margin-bottom:15px;"><i class="fa-solid fa-scale-balanced"></i> Adjudicação de Vencedor</h4>
            <p style="font-size:0.8rem; color:#aaa; margin-bottom:15px;">Selecione o motivo da aprovação da transportadora <strong style="color:white;">${transpNome}</strong> para o Auditoria:</p>
            
            <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:15px;">
                <label style="color:white; cursor:pointer;"><input type="radio" name="motivo-adj" value="Melhor Preço" checked> Melhor Preço</label>
                <label style="color:white; cursor:pointer;"><input type="radio" name="motivo-adj" value="Melhor Prazo / SLA"> Melhor Prazo / SLA</label>
                <label style="color:white; cursor:pointer;"><input type="radio" name="motivo-adj" value="Qualidade / Performance"> Qualidade / Performance Operacional</label>
                <label style="color:white; cursor:pointer;"><input type="radio" name="motivo-adj" value="Outro" onchange="document.getElementById('motivo-outro').style.display='block'"> Outro Motivo</label>
            </div>
            <input type="text" id="motivo-outro" placeholder="Especifique a causa exata..." style="display:none; width:100%; padding:8px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px; margin-bottom:15px;">
            
            <div style="display:flex; justify-content:flex-end; gap:10px;">
                <button class="mark-btn" onclick="document.getElementById('modal-justificativa').remove()">CANCELAR</button>
                <button class="mark-btn apply" style="border-color:#39FF14; color:#39FF14;" onclick="confirmarAdjudicacao('${viagemId}', '${lanceVencedorId}', '${transpNome}', '${transpCnpj}', ${valorFechado})">CONFIRMAR VENCEDOR</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', htmlJustificativa);
}

window.confirmarAdjudicacao = async function(viagemId, lanceVencedorId, transpNome, transpCnpj, valorFechado) {
    let motivo = document.querySelector('input[name="motivo-adj"]:checked').value;
    if (motivo === 'Outro') {
        motivo = document.getElementById('motivo-outro').value.trim();
        if(!motivo) { notify("Especifique o motivo da escolha para auditoria.", "error"); return; }
    }
    
    document.getElementById('modal-justificativa').innerHTML = '<div style="text-align:center; color:white;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Processando Adjudicação e Consolidando Benchmark...</div>';
    
    try {
        const agora = new Date();
        const snapOE = await db.collection('viagens').doc(viagemId).get();
        const dadosOE = snapOE.data();

        // 1. Atualiza a OE Principal
        await db.collection('viagens').doc(viagemId).update({
            statusTracking: 'FRETE CAPTADO', transportadora: transpNome, transportadoraCNPJ: transpCnpj,
            valorFechado: valorFechado, motivoAdjudicacao: motivo, adjudicadoPor: CURRENT_USER.name,
            dataAdjudicacao: agora.toISOString(),
            deadlineComparecimento: new Date(agora.getTime() + (36 * 60 * 60 * 1000)).toISOString()
        });

        // 2. REGISTRO DE BENCHMARK (CONSOLIDAÇÃO HISTÓRICA)
        const ufDestino = (dadosOE.paradas && dadosOE.paradas.length > 0) ? dadosOE.paradas[dadosOE.paradas.length - 1].estado : 'N/A';
        await StorageManager.saveBenchmarkFrete({
            idViagem: viagemId,
            valor: valorFechado,
            peso: dadosOE.pesoTotal || 0,
            origem: "CE", 
            destinoUF: ufDestino,
            transportadora: transpNome,
            cnpj: transpCnpj,
            motivo: motivo,
            fluxo: dadosOE.fluxo || 'OUTBOUND'
        });

        // 3. Efeito Dominó nos lances (Mesma lógica sua)
        const snapLances = await db.collection('bid_lances').where('viagemId', '==', viagemId).get();
        const batch = db.batch();
        snapLances.docs.forEach(d => {
            const ref = db.collection('bid_lances').doc(d.id);
            if (d.id === lanceVencedorId) batch.update(ref, { status: 'VENCEDOR' });
            else batch.update(ref, { status: 'RECUSADO' });
        });
        await batch.commit();
        
        document.getElementById('modal-justificativa').remove();
        if(document.getElementById('modal-sala')) { document.getElementById('modal-sala-backdrop').remove(); document.getElementById('modal-sala').remove(); }
        notify("Martelo batido! Preço gravado no histórico de benchmark.", "success");
        renderViagens(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao fechar o Frete.", "error"); }
}

// 4. TERCEIRO VENCEDOR: A Alocação Operacional On-The-Fly
window.abrirModalAlocacaoVeiculo = function(id_doc) {
    const htmlAlocacao = `
        <div id="modal-alocacao-veiculo" style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:90%; max-width:400px; background:#1A1D21; border:1px solid var(--eletra-aqua); border-radius:8px; z-index:10000; padding:20px; box-shadow:0 10px 30px rgba(0,0,0,0.9);">
            <h4 style="color:var(--eletra-aqua); margin-bottom:15px;"><i class="fa-solid fa-truck-fast"></i> Alocação Operacional</h4>
            <p style="font-size:0.8rem; color:#aaa; margin-bottom:15px;">A Eletra aprovou sua proposta! Informe o veículo e motorista que realizarão a operação para iniciar a rota.</p>
            
            <div class="form-row-col" style="margin-bottom:10px;">
                <label>Placa do Veículo (Cavalo)*</label>
                <input type="text" id="aloc-placa" placeholder="ABC-1234" style="width:100%; padding:8px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px; text-transform:uppercase;">
            </div>
            <div class="form-row-col" style="margin-bottom:15px;">
                <label>Nome do Motorista (Ou CPF)*</label>
                <input type="text" id="aloc-motorista" placeholder="Nome Completo" style="width:100%; padding:8px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px;">
            </div>
            
            <div style="font-size:0.65rem; color:#888; margin-bottom:15px; text-align:justify;">* Nota: Se a Placa ou Motorista informados não existirem na sua base, o sistema os cadastrará automaticamente vinculados ao seu CNPJ.</div>
            
            <div style="display:flex; justify-content:flex-end; gap:10px;">
                <button class="mark-btn" onclick="document.getElementById('modal-alocacao-veiculo').remove()">FECHAR</button>
                <button class="mark-btn apply" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua);" onclick="confirmarAlocacaoVeiculo('${id_doc}')">VINCULAR E INICIAR</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', htmlAlocacao);
}

window.confirmarAlocacaoVeiculo = async function(id_doc) {
    const placa = document.getElementById('aloc-placa').value.trim().toUpperCase();
    const motorista = document.getElementById('aloc-motorista').value.trim();
    
    if(!placa || !motorista) { notify("Placa e Motorista são obrigatórios.", "error"); return; }
    
    document.getElementById('modal-alocacao-veiculo').innerHTML = '<div style="text-align:center; color:white;"><i class="fa-solid fa-spinner fa-spin fa-2x"></i><br><br>Sincronizando Frota...</div>';
    
    try {
        await db.collection('viagens').doc(id_doc).update({
            placa: placa, motorista: motorista,
            statusTracking: 'EM TRÂNSITO', // Avança o status
            dataAlocacaoVeiculo: new Date().toISOString()
        });
        document.getElementById('modal-alocacao-veiculo').remove();
        notify("Veículo alocado e viagem iniciada com sucesso!", "success");
        renderViagens(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao alocar veículo.", "error"); }
}

/* =========================================================
   GERAÇÃO DE AUDITORIA EM PDF (COMPLIANCE)
   ========================================================= */
window.gerarDossiePDF = async function(id_viagem) {
    notify("Compilando dados para o Auditoria...", "info");
    
    try {
        // 1. Busca os dados da OE (Vencedor, Motivo, Autor)
        const docViagem = await db.collection('viagens').doc(id_viagem).get();
        if(!docViagem.exists) { notify("OE não encontrada.", "error"); return; }
        const v = docViagem.data();

        // 2. Busca o histórico de Lances daquela OE
        const snapLances = await db.collection('bid_lances').where('viagemId', '==', id_viagem).get();
        let lances = snapLances.docs.map(d => d.data());
        
        // Ordena os lances: Vencedor primeiro, depois pelo menor preço
        lances.sort((a, b) => {
            if(a.status === 'VENCEDOR') return -1;
            if(b.status === 'VENCEDOR') return 1;
            return a.valorR$ - b.valorR$;
        });

        // 3. Monta a tabela de histórico
        let linhasLances = lances.length === 0 ? '<tr><td colspan="5" style="text-align:center; padding:10px;">Sem concorrência registrada. Fechamento direto.</td></tr>' : lances.map(l => {
            let corStatus = l.status === 'VENCEDOR' ? 'color: green; font-weight:bold;' : (l.status === 'RECUSADO' || l.status === 'SUPERADO' ? 'color: red;' : 'color: black;');
            return `
                <tr>
                    <td style="padding: 8px; border-bottom: 1px solid #ddd;">${new Date(l.dataLance).toLocaleString('pt-BR')}</td>
                    <td style="padding: 8px; border-bottom: 1px solid #ddd;">${l.transportadoraNome}</td>
                    <td style="padding: 8px; border-bottom: 1px solid #ddd;">R$ ${l.valorR$.toLocaleString('pt-BR', {minimumFractionDigits:2})}</td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">${l.slaDias > 0 ? l.slaDias + ' Dias<br>' : ''}<span style="font-size:10px;color:#666;">Coleta: ${l.dataColeta ? l.dataColeta.split('-').reverse().join('/') : '-'}</span></td>
                    <td style="padding: 8px; border-bottom: 1px solid #ddd; ${corStatus}">${l.status} (Rodada ${l.rodada || 1})</td>
                </tr>
            `;
        }).join('');

        // 4. Constrói o HTML Temporário com Fundo Branco (Padrão Corporativo)
        const containerHtml = document.createElement('div');
        containerHtml.style.padding = '30px';
        containerHtml.style.fontFamily = 'Arial, sans-serif';
        containerHtml.style.color = '#000';
        containerHtml.style.background = '#FFF';
        
        containerHtml.innerHTML = `
            <div style="text-align: center; border-bottom: 2px solid #FF8200; padding-bottom: 10px; margin-bottom: 20px;">
                <h1 style="color: #FF8200; margin: 0;">ELETRA ENERGY</h1>
                <h2 style="margin: 5px 0;">Negociação - Auditoria de Fretes</h2>
            </div>
            
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
                <tr>
                    <td style="padding: 8px; border: 1px solid #333; background: #f4f4f4;"><strong>ID Sistema / Ref OE:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333;">${id_viagem}</td>
                    <td style="padding: 8px; border: 1px solid #333; background: #f4f4f4;"><strong>Data Emissão:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333;">${new Date().toLocaleString('pt-BR')}</td>
                </tr>
                <tr>
                    <td style="padding: 8px; border: 1px solid #333; background: #f4f4f4;"><strong>Transp. Vencedora:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333;">${v.transportadora || 'N/A'}</td>
                    <td style="padding: 8px; border: 1px solid #333; background: #f4f4f4;"><strong>CNPJ:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333;">${v.transportadoraCNPJ || 'N/A'}</td>
                </tr>
                <tr>
                    <td style="padding: 8px; border: 1px solid #333; background: #e8f5e9;"><strong>Valor Fechado:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333; color: green; font-weight: bold;">R$ ${(v.valorFechado || 0).toLocaleString('pt-BR', {minimumFractionDigits:2})}</td>
                    <td style="padding: 8px; border: 1px solid #333; background: #f4f4f4;"><strong>Status Atual:</strong></td>
                    <td style="padding: 8px; border: 1px solid #333;">${v.statusTracking}</td>
                </tr>
            </table>

            <h3 style="margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 5px;">Justificativa de Adjudicação (Aprovação)</h3>
            <div style="background: #f9f9f9; padding: 15px; border-left: 4px solid #00D4FF; margin-bottom: 25px; font-size: 14px;">
                <p><strong>Aprovado por:</strong> ${v.adjudicadoPor || 'Sistema'}</p>
                <p><strong>Data/Hora Aprovação:</strong> ${v.dataAdjudicacao ? new Date(v.dataAdjudicacao).toLocaleString('pt-BR') : 'N/A'}</p>
                <p><strong>Motivo Base:</strong> <span style="background: #FFF; padding: 2px 5px; border: 1px solid #ccc;">${v.motivoAdjudicacao || 'Aprovação Direta'}</span></p>
            </div>

            <h3 style="margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 5px;">Histórico de Concorrência (Lances)</h3>
            <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left;">
                <thead>
                    <tr style="background: #333; color: #FFF;">
                        <th style="padding: 8px;">Data / Hora</th>
                        <th style="padding: 8px;">Transportadora Participante</th>
                        <th style="padding: 8px;">Valor Ofertado</th>
                    <th style="padding: 8px;">Prazo de Entrega / Coleta</th>
                        <th style="padding: 8px;">Resultado</th>
                    </tr>
                </thead>
                <tbody>
                    ${linhasLances}
                </tbody>
            </table>
            
            <div style="margin-top: 50px; text-align: center; font-size: 12px; color: #777;">
                Documento gerado automaticamente pelo sistema EletraLog TMS.<br>
                Garante a rastreabilidade e compliance do processo de Sourcing Logístico.
            </div>
        `;

        // 5. Configuração e Geração via html2pdf
        const opt = {
            margin:       10,
            filename:     `Dossie_Auditoria_${id_viagem}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { scale: 2 },
            jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        html2pdf().set(opt).from(containerHtml).save().then(() => {
            notify("PDF de Auditoria gerado e descarregado com sucesso!", "success");
        });

    } catch (e) {
        console.error("Erro na geração do PDF: ", e);
        notify("Erro ao gerar PDF de Auditoria.", "error");
    }
}

/* ==========================================================
   AGENDAMENTO DE DOCAS (INBOUND E OUTBOUND)
   ========================================================== */
window.selectedSlots = [];
window.selectedOutboundSlots = [];

window.renderAgendamentos = function(container) {
    const isTerceiro = (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1);    
    
    const template = document.getElementById('tpl-agendamentos');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-agendamentos não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    if (!isTerceiro) {
        const btnOutbound = clone.getElementById('btn-tab-outbound');
        if (btnOutbound) btnOutbound.style.display = 'inline-block';
        
        const tabOutbound = clone.getElementById('outbound');
        if (tabOutbound) tabOutbound.style.display = 'none';
    }
    
    const inDate = clone.getElementById('in-date');
    if (inDate) inDate.value = SYSTEM_DATE_STR;
    
    const outDate = clone.getElementById('out-date');
    if (outDate) outDate.value = SYSTEM_DATE_STR;
    
    if (isTerceiro && CURRENT_USER.cnpjVinculado) {
        const inputCnpjTransp = clone.getElementById('input-cnpj-transp');
        if (inputCnpjTransp) {
            inputCnpjTransp.value = CURRENT_USER.cnpjVinculado;
            inputCnpjTransp.readOnly = true;
            inputCnpjTransp.style.background = '#333';
        }
    }
    
    if (isTerceiro && CURRENT_USER.nomeEmpresa) {
        const inputTransp = clone.getElementById('input-transp');
        if (inputTransp) {
            inputTransp.value = CURRENT_USER.nomeEmpresa;
            inputTransp.readOnly = true;
            inputTransp.style.background = '#333';
        }
    }
    
    const wrapper = clone.getElementById('agendamentos-container');
    
    wrapper.addEventListener('click', function(e) {
        const tabBtn = e.target.closest('.tab-btn');
        if (tabBtn) {
            const targetId = tabBtn.getAttribute('data-target');
            if (targetId) {
                const propsContainer = tabBtn.closest('.props-container');
                propsContainer.querySelectorAll('.tab-content').forEach(c => {
                    c.classList.remove('active');
                    if (c.id === 'outbound' && c.classList.contains('active') === false && c.id !== targetId) {
                        c.style.display = 'none';
                    }
                });
                propsContainer.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                const target = document.getElementById(targetId);
                if(target) {
                    target.classList.add('active');
                    if (targetId === 'outbound') target.style.display = 'block';
                }
                tabBtn.classList.add('active');
                
                if (targetId === 'inbound') window.updateInboundSlots();
                if (targetId === 'outbound') window.updateOutboundSlots();
                if (targetId === 'lista-ag') window.carregarListaAgendamentos();
            }
            return;
        }

        if (e.target.closest('#btn-liberar-in')) {
            window.handleLiberar();
            return;
        }

        if (e.target.closest('#btn-save-in')) {
            window.saveBooking();
            return;
        }

        if (e.target.closest('#btn-liberar-out')) {
            window.handleLiberarOutbound();
            return;
        }

        if (e.target.closest('#btn-save-out')) {
            window.saveOutboundBooking();
            return;
        }
        
        const btnEditAg = e.target.closest('.btn-edit-ag');
        if (btnEditAg) {
            window.prepararEdicaoAgendamento(btnEditAg.getAttribute('data-ids'), btnEditAg.getAttribute('data-fluxo'));
            return;
        }
    });

    wrapper.addEventListener('change', function(e) {
        if (e.target.id === 'loc' || e.target.id === 'in-date') {
            window.updateInboundSlots();
        } else if (e.target.id === 'out-loc' || e.target.id === 'out-date') {
            window.updateOutboundSlots();
        }
    });

    wrapper.addEventListener('input', function(e) {
        if (e.target.id === 'input-cnpj-fornecedor') {
            if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
            if (typeof window.autoFillFornecedor === 'function') window.autoFillFornecedor(e.target, 'cnpj');
        } else if (e.target.id === 'input-fornecedor') {
            if (typeof window.autoFillFornecedor === 'function') window.autoFillFornecedor(e.target, 'nome');
        } else if (e.target.id === 'input-cnpj-transp') {
            if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
            if (typeof window.autoFillTransportadora === 'function') window.autoFillTransportadora(e.target, 'cnpj');
        } else if (e.target.id === 'input-transp') {
            if (typeof window.autoFillTransportadora === 'function') window.autoFillTransportadora(e.target, 'nome');
        } else if (e.target.id === 'out-cnpj-transp') {
            if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
        } else if (e.target.id === 'out-cliente') {
            if (typeof window.autoFillClienteOutbound === 'function') window.autoFillClienteOutbound(e.target);
        }
    });

    container.appendChild(clone);
    
    if(typeof carregarDropdownFornecedores === 'function') carregarDropdownFornecedores();
    if(typeof carregarDropdownTransportadoras === 'function') carregarDropdownTransportadoras();
    if(typeof carregarDropdownClientes === 'function') carregarDropdownClientes();
    updateInboundSlots();
}

window.updateGridSlots = async function(gridId, dateId, locId, filterTipoFluxo, selectionArray) {
    const grid = document.getElementById(gridId);
    if(!grid) return;
    
    grid.innerHTML = '<div style="color:white; padding:20px; text-align:center;">Carregando agenda...</div>';
    
    // Limpa a seleção atual
    selectionArray.length = 0; 
    
    const date = document.getElementById(dateId).value;
    const location = document.getElementById(locId).value;
    const isTerceiro = ROLE_PERMISSIONS[CURRENT_USER.role].level === 1;
    
    const allAppts = await StorageManager.getAppointments();
    const occupiedSlots = allAppts.filter(a => a.date === date && a.location === location && (a.tipoFluxo || 'INBOUND') === filterTipoFluxo);

    let html = '';
    for (let h = 0; h < 24; h++) {
        for (let m = 0; m < 60; m += 10) {
            let time = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
            const booking = occupiedSlots.find(b => b.time === time);
            
            let className = '';
            let clickAction = '';
            let tooltip = 'Livre';

            if (booking) {
                const isSameCompany = (booking.userId === CURRENT_USER.id) || 
                                      (isTerceiro && CURRENT_USER.cnpjVinculado && booking.details.cnpjTransp === CURRENT_USER.cnpjVinculado);

                if (isSameCompany) {
                    className = 'my-booking'; 
                    clickAction = `toggleSlot(this, '${time}', ${gridId === 'inbound-slots' ? 'window.selectedSlots' : 'selectedOutboundSlots'})`;
                    tooltip = `Minha Carga: ${booking.details.poMat || booking.details.oe || ''}`;
                } else {
                    className = 'occupied-by-others';
                    if (isTerceiro) {
                        tooltip = `Horário Ocupado`;
                        clickAction = ''; 
                    } else {
                        clickAction = `toggleSlot(this, '${time}', ${gridId === 'inbound-slots' ? 'window.selectedSlots' : 'window.selectedOutboundSlots'})`;
                        tooltip = `Ocupado por: ${booking.userName} (${booking.details.poMat || booking.details.oe || '-'})`;
                    }
                }
            } else {
                if(!isTerceiro || (isTerceiro && gridId === 'inbound-slots')) {
                    clickAction = `toggleSlot(this, '${time}', ${gridId === 'inbound-slots' ? 'window.selectedSlots' : 'window.selectedOutboundSlots'})`;
                }
            }
            html += `<div class="time-slot ${className}" title="${tooltip}" onclick="${clickAction}">${time}</div>`;
        }
    }
    grid.innerHTML = html;
}

window.updateInboundSlots = function() { window.updateGridSlots('inbound-slots', 'in-date', 'loc', 'INBOUND', window.selectedSlots); }
window.updateOutboundSlots = function() { window.updateGridSlots('outbound-slots', 'out-date', 'out-loc', 'OUTBOUND', window.selectedOutboundSlots); }

window.toggleSlot = function(el, time, targetArray) {
    const canManageSlots = ROLE_PERMISSIONS[CURRENT_USER.role].level >= 2;
    if (el.classList.contains('occupied-by-others') && !canManageSlots) return;
    
    // Converte a string de hora (ex: "08:10") para minutos totais desde a meia-noite
    const timeToMinutes = (t) => {
        let [h, m] = t.split(':').map(Number);
        return h * 60 + m;
    };

    if (el.classList.contains('selected')) {
        el.classList.remove('selected');
        const index = targetArray.indexOf(time);
        if (index > -1) targetArray.splice(index, 1);
        
        // Se a desmarcação "partir" o bloco no meio, limpa tudo por segurança
        if (targetArray.length > 1) {
            targetArray.sort((a,b) => timeToMinutes(a) - timeToMinutes(b));
            let isContinuo = true;
            for(let i = 1; i < targetArray.length; i++) {
                if (timeToMinutes(targetArray[i]) - timeToMinutes(targetArray[i-1]) !== 10) {
                    isContinuo = false; break;
                }
            }
            if(!isContinuo) {
                notify("A seleção de horários fragmentada não é permitida.", "info");
                targetArray.length = 0;
                if(el.closest('#inbound-slots')) updateInboundSlots();
                else updateOutboundSlots();
                return;
            }
        }
    } else {
        // Validação de Adjacência: Só permite se o array estiver vazio OU for vizinho de uma ponta
        if (targetArray.length > 0) {
            targetArray.sort((a,b) => timeToMinutes(a) - timeToMinutes(b));
            const newMinutes = timeToMinutes(time);
            const firstMinutes = timeToMinutes(targetArray[0]);
            const lastMinutes = timeToMinutes(targetArray[targetArray.length - 1]);
            
            // Só deixa marcar se for exatamente 10 min antes do primeiro bloco ou 10 min depois do último bloco
            if (newMinutes !== firstMinutes - 10 && newMinutes !== lastMinutes + 10) {
                notify("Você deve selecionar blocos de horário em sequência.", "error");
                return;
            }
        }
        
        el.classList.add('selected');
        targetArray.push(time);
    }
}

window.saveBooking = async function() {
    const date = document.getElementById('in-date').value;
    const location = document.getElementById('loc').value;
    const poMat = document.getElementById('input-po-mat').value.trim();
    const nf = document.getElementById('input-nf').value.trim();
    const fornecedor = document.getElementById('input-fornecedor').value.trim();
    const cnpjFornecedor = document.getElementById('input-cnpj-fornecedor').value.trim();
    const solicitante = document.getElementById('input-solicitante').value.trim(); 
    const comprador = document.getElementById('input-comprador').value.trim();    
    const transp = document.getElementById('input-transp').value.trim();
    const cnpjTransp = document.getElementById('input-cnpj-transp').value.trim();
    const poFrete = document.getElementById('input-po-frete').value.trim();
    const ctrc = document.getElementById('input-ctrc').value.trim();
    const tipoVeiculo = document.getElementById('input-tipo-veiculo').value; 
    const obs = document.getElementById('input-obs').value.trim();

    if (window.selectedSlots.length === 0) { notify("Selecione um horário.", "error"); return; }
    if (!poMat || !nf || !solicitante || !comprador || !poFrete) { notify("Preencha campos obrigatórios (*).", "error"); return; }
    const editIdStr = document.getElementById('edit-agendamento-id') ? document.getElementById('edit-agendamento-id').value : null;
    const blocosOrdenados = [...window.selectedSlots].sort();
    const horaFinalDoBloco = blocosOrdenados[blocosOrdenados.length - 1];
    // --- FLUXO 1: EDIÇÃO ---
    if (editIdStr) {
        if (!confirm(`Confirmar a atualização dos dados e/ou horários para este agendamento?`)) return;
        
        const allAppts = await StorageManager.getAppointments();
        const oldIdsArray = editIdStr.split(',');
        const conflitos = allAppts.filter(a => a.date === date && a.location === location && window.selectedSlots.includes(a.time) && !oldIdsArray.includes(a.id_doc));
        
        if (conflitos.length > 0) {
            notify(`ERRO: A nova janela de horário selecionada colide com outro veículo.`, "error");
            updateInboundSlots(); 
            return;
        }

        const basePayload = {
            date: date,
            location: location,
            statusUpdatedAt: new Date().toISOString(),
            statusUpdatedBy: CURRENT_USER.name,
            details: { poMat, nf, fornecedor, cnpjFornecedor, solicitante, comprador, transp, cnpjTransp, poFrete, ctrc, tipoVeiculo, obs }
        };

        const res = await StorageManager.updateFullAppointmentBlock(editIdStr, basePayload, window.selectedSlots);
        
        if (res.success) {
            document.getElementById('edit-agendamento-id').value = '';
            document.querySelector('#inbound .apply').innerText = "SALVAR AGENDAMENTO";
            notify("Operação atualizada e reestruturada no painel com sucesso!");
            window.selectedSlots = [];
            updateInboundSlots();
            
            // Limpa formulário após editar
            document.getElementById('input-po-mat').value = '';
            document.getElementById('input-nf').value = '';
            document.getElementById('input-po-frete').value = '';
            document.getElementById('input-ctrc').value = '';
        } else { notify(res.msg, "error"); }
        return;
    }

    // --- FLUXO 2: CRIAÇÃO NOVA ---
    const allAppts = await StorageManager.getAppointments();
    const conflict = allAppts.find(a => a.date === date && a.location === location && selectedSlots.includes(a.time));
    if (conflict) { notify(`ERRO: Horário ${conflict.time} acabou de ser ocupado.`, "error"); updateInboundSlots(); return; }

    if (!confirm(`Confirmar agendamento?`)) return;
    const loteTimestamp = new Date().toISOString();

    const newBookings = window.selectedSlots.map(time => ({
        id: Date.now() + Math.random(),
        date, 
        time, 
        timeEnd: horaFinalDoBloco,
        location,
        userId: CURRENT_USER.id,
        userName: CURRENT_USER.name,
        timestamp: loteTimestamp, 
        tipoFluxo: 'INBOUND',
        status: 'AGENDADO',
        details: { poMat, nf, fornecedor, cnpjFornecedor, solicitante, comprador, transp, cnpjTransp, poFrete, ctrc, tipoVeiculo, obs }
    }));

    await StorageManager.saveAppointments(newBookings);
    StorageManager.logAction("INCLUSÃO", `Agendou ${window.selectedSlots.length} slots. PO: ${poMat}`);
    window.notify("Agendado com sucesso!");
    window.selectedSlots.length = 0;
    window.updateInboundSlots();
    
    // Limpa formulário
    document.getElementById('input-po-mat').value = '';
    document.getElementById('input-nf').value = '';
    document.getElementById('input-po-frete').value = '';
    document.getElementById('input-ctrc').value = '';
}

window.saveOutboundBooking = async function() {
    const date = document.getElementById('out-date').value;
    const location = document.getElementById('out-loc').value;
    const oe = document.getElementById('out-oe').value.trim();
    const nf = document.getElementById('out-nf').value.trim();
    const valorNF = document.getElementById('out-valor').value.trim();
    const transp = document.getElementById('out-transp').value.trim();
    const cnpjTransp = document.getElementById('out-cnpj-transp').value.trim();
    const cliente = document.getElementById('out-cliente').value.trim();
    const uf = document.getElementById('out-uf').value.trim();
    const veiculo = document.getElementById('out-veiculo').value;
    const placa = document.getElementById('out-placa').value.trim();
    const obs = document.getElementById('out-obs').value.trim();

    if (window.selectedOutboundSlots.length === 0) { notify("Selecione os horários para carregamento.", "error"); return; }
    if (!oe || !nf || !valorNF) { notify("Preencha O.E., NF e Valor da Carga.", "error"); return; }

    const conflict = (await StorageManager.getAppointments()).find(a => a.date === date && a.location === location && window.selectedOutboundSlots.includes(a.time));
    if (conflict) { notify(`ERRO: Doca ocupada no horário ${conflict.time}.`, "error"); window.updateOutboundSlots(); return; }

    if (!confirm(`Confirmar Ordem de Embarque para Expedição?`)) return;
    const loteTimestamp = new Date().toISOString();
    const blocosOrdenadosOut = [...window.selectedOutboundSlots].sort();
    const horaFinalDoBlocoOut = blocosOrdenadosOut[blocosOrdenadosOut.length - 1];

    const newBookings = window.selectedOutboundSlots.map(time => ({
        id: Date.now() + Math.random(), date, time, timeEnd: horaFinalDoBlocoOut, location,
        userId: CURRENT_USER.id, userName: CURRENT_USER.name, timestamp: loteTimestamp, 
        tipoFluxo: 'OUTBOUND', status: 'AGENDADO',
        details: { oe, nf, valorNF, transp, cnpjTransp, cliente, uf, tipoVeiculo: veiculo, placa, obs }
    }));

    await StorageManager.saveAppointments(newBookings);
    
    // --- ÉPICO 2: SLA DINÂMICO (SOBRESCRITA DA EXPEDIÇÃO) ---
    try {
        const snap = await db.collection('viagens').where('id_doc', '==', oe).get();
        if(!snap.empty) {
            const vDoc = snap.docs[0];
            const novaDeadline = new Date(Date.now() + (24 * 60 * 60 * 1000)).toISOString();
            await db.collection('viagens').doc(vDoc.id).update({
                deadlineComparecimento: novaDeadline,
                dataAgendamentoOutbound: loteTimestamp
            });
        }
    } catch(e) { console.log("OE não localizada para a sobrescrita de SLA."); }

    StorageManager.logAction("EXPEDIÇÃO", `O.E. gerada/agendada: ${oe} | Destino: ${cliente}`);
    notify("Agendamento realizado! (SLA de até 24h após agendamento)", "success");
    window.selectedOutboundSlots = [];
    window.updateOutboundSlots();
}

window.handleLiberar = async function() {
    if (window.selectedSlots.length === 0) { notify("Selecione um horário para liberar.", "error"); return; }
    if (!confirm(`Liberar/Cancelar ${window.selectedSlots.length} horários no INBOUND?`)) return;
    const date = document.getElementById('in-date').value;
    const location = document.getElementById('loc').value;
    let successCount = 0;
    for (const time of window.selectedSlots) {
        const res = await StorageManager.cancelAppointment(date, time, location, 'INBOUND');
        if(res.success) successCount++;
        else notify(res.msg, "error");
    }
    if (successCount > 0) { 
        notify(`${successCount} slots liberados e cancelados com sucesso.`); 
        window.selectedSlots = [];
        const editId = document.getElementById('edit-agendamento-id');
        if (editId) editId.value = '';
        const btnSave = document.querySelector('#inbound .apply');
        if (btnSave) btnSave.innerText = "SALVAR AGENDAMENTO";
        window.updateInboundSlots(); 
    }
}

window.handleLiberarOutbound = async function() {
    if (window.selectedOutboundSlots.length === 0) { notify("Selecione um horário para liberar.", "error"); return; }
    if (!confirm(`Liberar/Cancelar ${window.selectedOutboundSlots.length} horários no OUTBOUND?`)) return;
    const date = document.getElementById('out-date').value;
    const location = document.getElementById('out-loc').value;
    let successCount = 0;
    for (const time of window.selectedOutboundSlots) {
        const res = await StorageManager.cancelAppointment(date, time, location, 'OUTBOUND');
        if(res.success) successCount++;
        else notify(res.msg, "error");
    }
    if (successCount > 0) { 
        notify(`${successCount} slots expedidos cancelados.`); 
        window.selectedOutboundSlots = [];
        window.updateOutboundSlots(); 
    }
}

window.carregarListaAgendamentos = async function() {
    const tbody = document.getElementById('tbody-lista-ag');
    if(!tbody) return;
    
    const userLevel = ROLE_PERMISSIONS[CURRENT_USER.role].level;
    const isGestorOrMaster = userLevel >= 3;
    const isTerceiro = userLevel === 1;
    
    const appts = await StorageManager.getAppointments();
    let filtrados = appts;
    
    if (!isGestorOrMaster) {
        filtrados = appts.filter(a => {
            const isOwner = a.userId === CURRENT_USER.id;
            const isSameCompany = isTerceiro && CURRENT_USER.cnpjVinculado && a.details.cnpjTransp === CURRENT_USER.cnpjVinculado;
            return isOwner || isSameCompany;
        });
    }

    const grouped = {};
    filtrados.forEach(a => {
        const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`;
        if(!grouped[key]) {
            grouped[key] = {
                ids: [], timeStart: a.time, timeEnd: a.time,
                date: a.date, tipoFluxo: a.tipoFluxo || 'INBOUND',
                details: a.details, status: a.status || 'AGENDADO'
            };
        }
        grouped[key].ids.push(a.id_doc);
        if (a.time < grouped[key].timeStart) grouped[key].timeStart = a.time;
        if (a.time > grouped[key].timeEnd) grouped[key].timeEnd = a.time;
    });

    const calcRealEnd = (timeStr) => {
        let [h, m] = timeStr.split(':').map(Number);
        m += 10; if (m >= 60) { h++; m -= 60; }
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    const groupedArray = Object.values(grouped).sort((a,b) => new Date(b.date) - new Date(a.date) || b.timeStart.localeCompare(a.timeStart));

    let html = groupedArray.map(g => {
        const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
        const ref = g.tipoFluxo === 'OUTBOUND' ? `OE: ${g.details.oe}` : `PO: ${g.details.poMat}`;
        const comp = g.tipoFluxo === 'OUTBOUND' ? g.details.cliente : g.details.fornecedor;
        const idsString = g.ids.join(',');

        return `
        <tr style="border-bottom:1px solid #333;">
            <td>${g.date.split('-').reverse().join('/')} <br> <strong style="color:var(--eletra-aqua)">${timeWindow}</strong></td>
            <td><span style="font-size:0.65rem; background:#333; padding:2px 4px; border-radius:3px;">${g.tipoFluxo}</span></td>
            <td>${ref} <br> <span style="font-size:0.7rem; color:#888;">NF: ${g.details.nf}</span></td>
            <td>${comp || '-'}</td>
            <td>${g.details.transp || '-'}</td>
            <td><span style="border:1px solid #555; padding:2px 5px; border-radius:3px; font-size:0.7rem; color:${g.status==='CANCELADO'?'#FF3131':'#aaa'}">${g.status}</span></td>
            <td style="text-align:right;">
                ${g.status !== 'CANCELADO' && g.status !== 'FINALIZADO' ? `<button class="mark-btn btn-edit-ag" data-ids="${idsString}" data-fluxo="${g.tipoFluxo}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px;" title="Editar / Reagendar"><i class="fa-solid fa-pen"></i> EDITAR</button>` : '-'}
            </td>
        </tr>`;
    }).join('');

    tbody.innerHTML = html || '<tr><td colspan="7" style="text-align:center;">Nenhum agendamento ativo de sua responsabilidade foi encontrado.</td></tr>';
}

window.prepararEdicaoAgendamento = async function(idsString, fluxo = 'INBOUND') {
    const appts = await StorageManager.getAppointments();
    const idArray = idsString.split(',');
    
    const appt = appts.find(a => a.id_doc === idArray[0]);
    if(!appt) { notify("Agendamento não localizado na base.", "error"); return; }

    const todosSlots = appts.filter(a => idArray.includes(a.id_doc)).map(a => a.time);

    loadPage('Agendamentos', 'TRANSPORTE');
    
    setTimeout(() => {
        if(fluxo === 'INBOUND' || !fluxo) {
            switchTab('inbound');
            document.getElementById('edit-agendamento-id').value = idsString; 
            document.getElementById('loc').value = appt.location || 'Doca';
            document.getElementById('in-date').value = appt.date;
            
            document.getElementById('input-po-mat').value = appt.details.poMat || '';
            document.getElementById('input-nf').value = appt.details.nf || '';
            document.getElementById('input-cnpj-fornecedor').value = appt.details.cnpjFornecedor || '';
            document.getElementById('input-fornecedor').value = appt.details.fornecedor || '';
            document.getElementById('input-solicitante').value = appt.details.solicitante || '';
            document.getElementById('input-comprador').value = appt.details.comprador || '';
            document.getElementById('input-cnpj-transp').value = appt.details.cnpjTransp || '';
            document.getElementById('input-transp').value = appt.details.transp || '';
            document.getElementById('input-po-frete').value = appt.details.poFrete || '';
            document.getElementById('input-ctrc').value = appt.details.ctrc || '';
            document.getElementById('input-tipo-veiculo').value = appt.details.tipoVeiculo || '';
            document.getElementById('input-obs').value = appt.details.obs || '';
            window.selectedSlots = [...todosSlots]; 
            window.updateInboundSlots();
            
            const btnSave = document.querySelector('#inbound .apply');
            if(btnSave) btnSave.innerText = "ATUALIZAR DADOS";
            
            document.getElementById('workspace').scrollTo({ top: 0, behavior: 'smooth' });
            notify("Para alterar a janela de tempo, adicione ou remova blocos de horário no mapa. Depois clique em Atualizar.", "info");
        } else {
            notify("Edição estrutural de Outbound seguirá a mesma lógica (Em fase de mapeamento).", "info");
        }
    }, 400); 
}

window.renderAgendamentosOutbound = function(container) {
    container.innerHTML = `
        <div style="padding: 20px;">
            <h3 style="color:var(--eletra-aqua); margin-bottom:15px;">
                <i class="fa-solid fa-stopwatch"></i> SLA de Captação e Alocação de Veículos (Outbound)
            </h3>
            <p style="color:#aaa; font-size:0.85rem; margin-bottom:20px; border-left: 3px solid var(--eletra-orange); padding-left: 10px;">
                As OEs listadas abaixo já tiveram o frete aceito (captado). O transportador tem um <strong>teto de 36 horas</strong> a partir do aceite para alocar o veículo. Ao clicar em agendar, esse teto é anulado e o monitoramento passa a focar na pontualidade da coleta agendada.
            </p>
            
            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Ref (OE / Pedido)</th>
                            <th>Destinos (Cidades)</th>
                            <th>Status / Data Aceite</th>
                            <th>Ação</th>
                        </tr>
                    </thead>
                    <tbody id="tbody-sla-outbound">
                        <tr><td colspan="4" style="text-align:center;">Buscando cargas no radar...</td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    `;

    carregarPainelSLAOutbound();
}

window.carregarPainelSLAOutbound = async function() {
    const tbody = document.getElementById('tbody-sla-outbound');
    if (!tbody) return;

    try {
        const isTerceiro = (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1);
        let query = db.collection('viagens').where('statusTracking', '==', 'FRETE CAPTADO');
        
        if (isTerceiro) {
            let uDoc = await db.collection('usuarios').doc(CURRENT_USER.id).get();
            let cnpj = uDoc.exists ? uDoc.data().cnpjVinculado : '';
            query = query.where('transportadoraCNPJ', '==', cnpj);
        }

        const snapshot = await query.get();
        tbody.innerHTML = '';

        if (snapshot.empty) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Nenhum frete aguardando agendamento no momento.</td></tr>';
            return;
        }

        snapshot.forEach(doc => {
            const v = doc.data();
            let destinosResumo = 'N/A';
            if (v.destinos && Array.isArray(v.destinos)) {
                destinosResumo = v.destinos.map(d => d.cidade || 'Rota').join(', ');
            }
            let dataAceite = v.dataAceite ? new Date(v.dataAceite).toLocaleString('pt-BR') : 'Sem registro';

            let tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight:bold; color:var(--eletra-aqua);">${v.idTransporte || doc.id}</td>
                <td style="font-size:0.85rem;">${destinosResumo}</td>
                <td style="font-size:0.85rem; color:var(--eletra-orange);">
                    <i class="fa-solid fa-clock"></i> Limite de 36h Ativo<br>
                    <small style="color:#aaa;">Aceito em: ${dataAceite}</small>
                </td>
                <td>
                    <button class="mark-btn action apply" onclick="abrirModalAgendamentoOutbound('${doc.id}')" style="font-size: 0.75rem;">
                        <i class="fa-solid fa-truck"></i> AGENDAR VEÍCULO
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (error) {
        console.error("Erro ao buscar SLA Outbound:", error);
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#FF3131;">Erro de conexão com o banco de dados.</td></tr>';
    }
}

window.abrirModalAgendamentoOutbound = function(id_doc) {
    let modal = document.getElementById('modal-agendamento-outbound');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-agendamento-outbound';
        // Estilo inline para garantir que sobreponha tudo
        modal.style.cssText = "display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:var(--bg-asfalto); padding:20px; border-radius:8px; border:1px solid var(--eletra-aqua); z-index:9999; width:90%; max-width:400px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);";
        
        modal.innerHTML = `
            <h3 style="color:var(--eletra-aqua); margin-bottom:15px; border-bottom:1px solid #333; padding-bottom:10px;">
                <i class="fa-solid fa-truck"></i> Agendar Veículo (Outbound)
            </h3>
            <input type="hidden" id="ag-out-id-doc">
            
            <div class="form-row-col" style="margin-bottom:10px;">
                <label>Placa do Veículo Ativo*</label>
                <input type="text" id="ag-out-placa" placeholder="Mecânica: ABC1234" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px; text-transform:uppercase;">
            </div>
            <div class="form-row-col" style="margin-bottom:10px;">
                <label>Nome do Motorista*</label>
                <input type="text" id="ag-out-motorista" placeholder="Nome Completo / CNH" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px;">
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-bottom:20px;">
                <div class="form-row-col">
                    <label>Data Prevista Coleta*</label>
                    <input type="date" id="ag-out-data" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px;">
                </div>
                <div class="form-row-col" style="display: ${tipoOperacao === 'OUTBOUND' ? 'block' : 'none'};">
                    <label>Horário de Coleta*</label>
                    <input type="time" id="ag-out-hora" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px;">
                </div>
            </div>
            
            <div style="font-size:0.7rem; color:#aaa; margin-bottom:15px; padding:8px; background:rgba(0,0,0,0.3); border-radius:4px; border-left:3px solid var(--eletra-orange);">
                Ao confirmar, o teto cego de 36h será anulado.
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px;">
                <button class="mark-btn action" onclick="fecharModalAgendamentoOutbound()">CANCELAR</button>
                <button class="mark-btn action apply" style="border-color:#39FF14; color:#39FF14;" onclick="salvarAgendamentoOutboundSLA()">CONFIRMAR</button>
            </div>
        `;
        document.body.appendChild(modal);
    }
    
    // Reseta os valores ao abrir
    document.getElementById('ag-out-id-doc').value = id_doc;
    document.getElementById('ag-out-placa').value = '';
    document.getElementById('ag-out-motorista').value = '';
    document.getElementById('ag-out-data').value = SYSTEM_DATE_STR;
    document.getElementById('ag-out-hora').value = '08:00';
    
    let backdrop = document.getElementById('modal-backdrop');
    if(backdrop) backdrop.style.display = 'block';
    modal.style.display = 'block';
}

window.confirmarAgendamentoOutbound = async function() {
    const id_doc = document.getElementById('ag-out-id-doc').value;
    const dataColeta = document.getElementById('ag-out-data').value;
    const horaColeta = document.getElementById('ag-out-hora').value;
    const placa = document.getElementById('ag-out-placa').value.trim();
    const motorista = document.getElementById('ag-out-motorista').value.trim();

    if (!dataColeta || !horaColeta || !placa || !motorista) {
        notify("Todos os campos do veículo e agendamento são obrigatórios.", "error");
        return;
    }

    // RECUPERA A O.E. PARA PEGAR A TRANSPORTADORA
    const docSnap = await db.collection('viagens').doc(id_doc).get();
    const v = docSnap.exists ? docSnap.data() : {};
    
    // COMPLIANCE CHECK ANTES DO AGENDAMENTO OUTBOUND
    const errosComp = await window.validateDocumentacaoEmDia(v.transportadora, placa, motorista);
    if (errosComp.length > 0) {
        alert("BLOQUEIO DE COMPLIANCE (Documentação Irregular):\n\nO veículo não pode ser agendado devido a pendências:\n\n- " + errosComp.join('\n- '));
        return;
    }

    if(!confirm(`Confirmar alocação? O SLA será recalculado para o teto de 24h após o horário do agendamento.`)) return;

    let updates = {
        placa: placa,
        motorista: motorista,
        dataColetaAgendada: dataColeta,
        horaColetaAgendada: horaColeta,
        statusTracking: 'PRONTO PARA INÍCIO' // Equivale a AGENDADO / PRONTO PARA COLETA
    };

    try {
        await db.collection('viagens').doc(id_doc).update(updates);
        StorageManager.logAction("AGENDAMENTO", `Veículo ${placa} alocado. SLA Teto anulado. Agendado para ${dataColeta} às ${horaColeta}.`);
        notify("Agendamento concluído com sucesso! Veículo liberado para a Doca.", "success");
        
        document.getElementById('modal-agendamento-outbound').style.display = 'none';
        document.getElementById('modal-backdrop').style.display = 'none';
        
        renderAgendamentosOutbound(document.getElementById('workspace'));
    } catch(e) {
        notify("Erro ao registrar agendamento.", "error");
    }
}

window.abrirModalDetalhesCarga = async function(id_doc) {
    try {
        const docViagem = await db.collection('viagens').doc(id_doc).get();
        if(!docViagem.exists) {
            notify("Viagem não encontrada.", "error");
            return;
        }
        const v = docViagem.data();
        
        let hasDangerousCargo = false;
        let hasFragileCargo = false;
        let obsList = [];
        let contatosHtml = '';
        let escopoHtml = '';
        
        // Verifica se a transportadora logada é a que captou a carga
        const isCaptadoPorMim = (v.transportadoraCNPJ === String(window.CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '')) && v.transportadoraCNPJ !== '';
        // Ou se o usuário é interno (level >= 2)
        const canViewContacts = (window.ROLE_PERMISSIONS[window.CURRENT_USER.role].level >= 2) || isCaptadoPorMim;
        
        // Coleta dados das paradas
        let totalPeso = v.pesoTotal || 0;
        let totalVol = 0;
        
        (v.paradas || []).forEach((p, index) => {
            if (p.fispq === 'SIM') hasDangerousCargo = true;
            if (p.fragil === 'SIM') hasFragileCargo = true;
            if (p.obs) obsList.push(`<strong>Ponto ${index + 1}:</strong> ${p.obs}`);
            
            p.cargas?.forEach(c => {
                totalVol += parseInt(c.qtd || 0);
            });
            
            if (canViewContacts) {
                let contatoNome = p.contatoNome || 'Não informado';
                let contatoTel = p.contatoTel || 'Não informado';
                let contatoEmail = p.contatoEmail || '';
                let emailStr = contatoEmail ? ` | ✉️ ${contatoEmail}` : '';
                contatosHtml += `
                    <div style="margin-bottom: 5px;">
                        <strong style="color:var(--eletra-aqua);">${index + 1}º Ponto (${p.cliente}):</strong><br>
                        <span style="font-size:0.8rem; color:#ccc;">👤 ${contatoNome} | 📞 ${contatoTel}${emailStr}</span>
                    </div>
                `;
            }
        });
        
        if (!canViewContacts) {
            contatosHtml = `<div style="padding:10px; background:rgba(255, 130, 0, 0.1); border:1px solid #FF8200; border-radius:4px; font-size:0.8rem; color:#FF8200;"><i class="fa-solid fa-lock"></i> Dados de contato serão liberados apenas após a captação do frete.</div>`;
        } else if (!contatosHtml) {
            contatosHtml = `<span style="font-size:0.8rem; color:#888;">Nenhum contato específico informado nas paradas.</span>`;
        }
        
        let alertasHtml = '';
        if (hasDangerousCargo) {
            alertasHtml += `<div style="background:#FF3131; color:white; padding:8px; border-radius:4px; font-weight:bold; margin-bottom:10px; font-size:0.85rem;"><i class="fa-solid fa-skull-crossbones"></i> ALERTA: Carga Perigosa / Química (Exige FISPQ)</div>`;
        }
        if (hasFragileCargo) {
            alertasHtml += `<div style="background:#FF8200; color:white; padding:8px; border-radius:4px; font-weight:bold; margin-bottom:10px; font-size:0.85rem;"><i class="fa-solid fa-wine-glass"></i> ALERTA: Carga Frágil / Eletrônica Sensível</div>`;
        }
        
        let prazoHtml = v.deadlineComparecimento ? new Date(v.deadlineComparecimento).toLocaleString('pt-BR') : 'Conforme Negociação';
        
        let dataCriacao = v.dataCriacaoViagem || v.dataCriacao || '';
        let dataColetaHtml = dataCriacao ? new Date(dataCriacao).toLocaleDateString('pt-BR') : 'N/A';
        
        escopoHtml = `
            <table style="width:100%; border-collapse:collapse; font-size:0.85rem; color:#ddd; margin-bottom:15px;">
                <tr><td style="padding:6px; border:1px solid #333; background:#111; color:#888; width:40%;">Data Emissão:</td><td style="padding:6px; border:1px solid #333;">${dataColetaHtml}</td></tr>
                <tr><td style="padding:6px; border:1px solid #333; background:#111; color:#888;">Prazo/Deadline:</td><td style="padding:6px; border:1px solid #333; color:var(--eletra-orange); font-weight:bold;">${prazoHtml}</td></tr>
                <tr><td style="padding:6px; border:1px solid #333; background:#111; color:#888;">Peso Total:</td><td style="padding:6px; border:1px solid #333;">${totalPeso} kg</td></tr>
                <tr><td style="padding:6px; border:1px solid #333; background:#111; color:#888;">Volume / Qtd:</td><td style="padding:6px; border:1px solid #333;">${totalVol} vol(s)</td></tr>
            </table>
        `;
        
        const modalId = 'modal-detalhes-carga';
        let modal = document.getElementById(modalId);
        if (!modal) {
            modal = document.createElement('div');
            modal.id = modalId;
            modal.style.cssText = "position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.85); z-index:10000; display:flex; justify-content:center; align-items:center;";
            document.body.appendChild(modal);
        }
        
        modal.innerHTML = `
            <div class="card" style="width:90%; max-width:550px; background:#1A1D21; border-color:var(--eletra-aqua); padding:20px; border-radius:8px; display:flex; flex-direction:column; max-height:90vh;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #333; padding-bottom:15px; margin-bottom:15px;">
                    <h3 style="color:var(--eletra-aqua); margin:0;"><i class="fa-solid fa-circle-info"></i> Detalhes da Carga - OE: ${v.oe || id_doc}</h3>
                    <button onclick="document.getElementById('${modalId}').remove()" style="background:none; border:none; color:white; font-size:1.5rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
                </div>
                
                <div style="overflow-y:auto; flex:1; padding-right:5px;">
                    ${alertasHtml}
                    
                    <h4 style="color:var(--eletra-orange); margin-bottom:10px; font-size:0.9rem; border-bottom:1px dashed #444; padding-bottom:5px;">📋 Escopo da Operação</h4>
                    ${escopoHtml}
                    
                    <h4 style="color:#39FF14; margin-bottom:10px; font-size:0.9rem; border-bottom:1px dashed #444; padding-bottom:5px;">📞 Dados de Contato</h4>
                    <div style="background:#111; padding:10px; border:1px solid #333; border-radius:4px; margin-bottom:15px;">
                        ${contatosHtml}
                    </div>
                    
                    <h4 style="color:#00D4FF; margin-bottom:10px; font-size:0.9rem; border-bottom:1px dashed #444; padding-bottom:5px;">📝 Observações</h4>
                    <div style="background:#111; padding:10px; border:1px solid #333; border-radius:4px; font-size:0.85rem; color:#ccc;">
                        ${obsList.length > 0 ? obsList.join('<br><br>') : '<em>Sem observações adicionais.</em>'}
                    </div>
                </div>
                
                <div style="text-align:right; margin-top:15px; border-top:1px solid #333; padding-top:15px;">
                    <button class="mark-btn" onclick="document.getElementById('${modalId}').remove()">FECHAR</button>
                </div>
            </div>
        `;
    } catch(e) {
        console.error("Erro ao abrir detalhes:", e);
        notify("Falha ao abrir os detalhes da carga.", "error");
    }
}

/* ==========================================================
   MANIFESTOS ELETRÔNICOS E IMPRESSÃO
   ========================================================== */
window.renderManifestos = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Manifestos...</div>';
    try {
        const snap = await db.collection('manifestos').get();
        const manifestos = snap.docs.map(d => ({ id_doc: d.id, ...d.data() }));

        let htmlRows = manifestos.sort((a,b) => new Date(b.dataCriacao) - new Date(a.dataCriacao)).map(m => {
            let btnAcoes = `
                <button class="mark-btn btn-ver-manifesto" data-id="${m.id_doc}" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua); padding:4px 8px;" title="Visualizar"><i class="fa-solid fa-eye"></i></button>
                <button class="mark-btn btn-imprimir-manifesto" data-id="${m.id_doc}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px;" title="Imprimir/PDF"><i class="fa-solid fa-print"></i></button>
            `;
            if (ROLE_PERMISSIONS[CURRENT_USER.role].level >= 3) {
                btnAcoes += `<button class="mark-btn btn-delete-manifesto" data-id="${m.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px;" title="Excluir"><i class="fa-solid fa-trash"></i></button>`;
            }

            return `
            <tr style="border-bottom:1px solid #333; cursor:pointer;" class="row-hover row-viagem-toggle" data-target="detalhe-${v.id_doc}">
                <td><strong style="color:var(--eletra-aqua);"><i class="fa-solid fa-file-lines"></i> ${m.id_doc}</strong><br><span style="font-size:0.7rem; color:#888;">${new Date(m.dataCriacao).toLocaleDateString('pt-BR')}</span></td>
                <td><span style="color:white;">${m.veiculo}</span><br><span style="font-size:0.7rem; color:#aaa;">Mot: ${m.motorista}</span></td>
                <td><strong style="color:var(--eletra-orange);">${m.viagens.length} O.E(s)</strong></td>
                <td>${m.criadoPor}</td>
                <td style="text-align:right;">${btnAcoes}</td>
            </tr>`;
        }).join('');

        const template = document.getElementById('tpl-manifestos');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-manifestos não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);
        
        const btnContainer = clone.getElementById('btn-novo-manifesto-container');
        if (btnContainer && ROLE_PERMISSIONS[CURRENT_USER.role].level >= 2) {
            btnContainer.innerHTML = `<button class="mark-btn action apply" id="btn-novo-manifesto"><i class="fa-solid fa-plus"></i> GERAR MANIFESTO</button>`;
        }
        
        const tbody = clone.getElementById('tbody-manifestos');
        if (tbody) tbody.innerHTML = htmlRows || '<tr><td colspan="5" style="text-align:center; padding:20px; color:#888;">Nenhum manifesto emitido.</td></tr>';

        const wrapper = document.createElement('div');
        wrapper.appendChild(clone);
        
        wrapper.addEventListener('click', function(e) {
            if (e.target.closest('#btn-novo-manifesto')) {
                window.abrirModalManifesto();
                return;
            }
            
            if (e.target.closest('#btn-cancelar-manifesto')) {
                window.fecharModalManifesto();
                return;
            }
            
            if (e.target.closest('#btn-salvar-manifesto')) {
                window.saveManifesto();
                return;
            }
            
            const btnVer = e.target.closest('.btn-ver-manifesto');
            if (btnVer) {
                window.verDetalhesManifesto(btnVer.getAttribute('data-id'));
                return;
            }
            
            const btnImprimir = e.target.closest('.btn-imprimir-manifesto');
            if (btnImprimir) {
                window.imprimirManifesto(btnImprimir.getAttribute('data-id'));
                return;
            }
            
            const btnDelete = e.target.closest('.btn-delete-manifesto');
            if (btnDelete) {
                window.deleteManifesto(btnDelete.getAttribute('data-id'));
                return;
            }
        });

        container.appendChild(wrapper);
    } catch (e) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar manifestos.</div>';
    }
}

window.abrirModalManifesto = function() {
    document.getElementById('man-veiculo').value = '';
    document.getElementById('man-motorista').value = '';
    document.getElementById('man-viagens').value = '';
    document.getElementById('modal-manifesto-backdrop').style.display = 'block';
    document.getElementById('modal-novo-manifesto').style.display = 'flex';
}

window.fecharModalManifesto = function() {
    document.getElementById('modal-manifesto-backdrop').style.display = 'none';
    document.getElementById('modal-novo-manifesto').style.display = 'none';
}

window.saveManifesto = async function() {
    const veiculo = document.getElementById('man-veiculo').value.trim();
    const motorista = document.getElementById('man-motorista').value.trim();
    const viagensStr = document.getElementById('man-viagens').value.trim();

    if (!veiculo || !viagensStr) {
        notify("Veículo e Códigos O.E. são obrigatórios.", "error");
        return;
    }

    const viagensArr = viagensStr.split(',').map(s => s.trim()).filter(s => s);
    const id_doc = `MAN-${Math.floor(Math.random()*900000)+100000}`;

    const payload = {
        veiculo,
        motorista,
        viagens: viagensArr,
        dataCriacao: new Date().toISOString(),
        criadoPor: CURRENT_USER.name,
        criadoPorId: CURRENT_USER.id
    };

    // COMPLIANCE CHECK DO MERCADO SPOT
    const transpValida = CURRENT_USER.nomeEmpresa || CURRENT_USER.name;
    const errosComp = await window.validateDocumentacaoEmDia(transpValida, veiculo, motorista);
    if (errosComp.length > 0) {
        alert("BLOQUEIO DE COMPLIANCE (Documentação Irregular):\n\nA Transportadora não pode ser alocada devido a pendências:\n\n- " + errosComp.join('\n- '));
        return;
    }

    try {
        await db.collection('manifestos').doc(id_doc).set(payload);
        notify("Manifesto emitido com sucesso!", "success");
        fecharModalManifesto();
        renderManifestos(document.getElementById('workspace'));
    } catch(e) {
        notify("Erro ao emitir manifesto.", "error");
    }
}

window.verDetalhesManifesto = async function(id) {
    try {
        const doc = await db.collection('manifestos').doc(id).get();
        if(!doc.exists) return;
        const m = doc.data();
        alert(`MANIFESTO: ${id}\nVeículo: ${m.veiculo}\nMotorista: ${m.motorista}\nEmissão: ${new Date(m.dataCriacao).toLocaleString('pt-BR')}\nOEs Vinculadas: ${m.viagens.join(', ')}`);
    } catch(e) {}
}

window.imprimirManifesto = function(id) {
    const win = window.open('', '_blank');
    win.document.write(`
        <html><head><title>Impressão Manifesto ${id}</title></head>
        <body style="font-family: Arial, sans-serif; padding: 40px; color: #333;">
            <h1 style="color: #FF8200;">ELETRA ENERGY</h1>
            <h2>Manifesto de Carga: ${id}</h2>
            <hr>
            <p><strong>Data de Emissão:</strong> ${new Date().toLocaleString('pt-BR')}</p>
            <p>Este documento acompanha a mercadoria e atesta o carregamento das Ordens de Embarque vinculadas.</p>
            <br><br>
            <div style="border: 1px solid #000; padding: 20px; width: 300px; text-align: center;">
                Assinatura do Motorista<br><br><br>
                ___________________________
            </div>
            <script>window.print(); window.close();</script>
        </body></html>
    `);
}

window.deleteManifesto = async function(id) {
    if(!confirm("Atenção! Excluir definitivamente este manifesto?")) return;
    try {
        await db.collection('manifestos').doc(id).delete();
        notify("Manifesto excluído.", "success");
        renderManifestos(document.getElementById('workspace'));
    } catch(e) {}
}

window.validateDocumentacaoEmDia = async function(transpNome, placa, motoristaNome) {
    const sysDate = new Date(SYSTEM_DATE_STR);
    let erros = [];

    if (transpNome && transpNome.trim() !== '') {
        const transps = await StorageManager.getTransportadoras();
        const t = transps.find(x => x.razao === transpNome || x.fantasia === transpNome);
        if (t) {
            if (t.rntrcValidade && new Date(t.rntrcValidade) < sysDate) erros.push(`Transportadora (${transpNome}): RNTRC vencido.`);
            if (t.seguros) {
                if (t.seguros.rctrc && t.seguros.rctrc.validade && new Date(t.seguros.rctrc.validade) < sysDate) erros.push(`Transportadora (${transpNome}): Seguro RCTR-C vencido.`);
                if (t.seguros.rcdc && t.seguros.rcdc.validade && new Date(t.seguros.rcdc.validade) < sysDate) erros.push(`Transportadora (${transpNome}): Seguro RC-DC vencido.`);
                if (t.seguros.rcv && t.seguros.rcv.validade && new Date(t.seguros.rcv.validade) < sysDate) erros.push(`Transportadora (${transpNome}): Seguro RC-V vencido.`);
            }
        } else {
            erros.push(`Transportadora '${transpNome}' não localizada na base de dados.`);
        }
    }
    if (motoristaNome && motoristaNome.trim() !== '') {
        const motoristas = await StorageManager.getMotoristas();
        const m = motoristas.find(x => x.nome.toUpperCase() === motoristaNome.toUpperCase() || x.cpf === motoristaNome.replace(/\D/g, ''));
        if (m) {
            if (m.cnhValidade && new Date(m.cnhValidade) < sysDate) erros.push(`Motorista (${m.nome}): CNH vencida.`);
            if (m.statusGR !== 'LIBERADO') erros.push(`Motorista (${m.nome}): Status na Gerenciadora de Risco consta como '${m.statusGR}'.`);
        } else {
            erros.push(`Motorista '${motoristaNome}' não cadastrado na base de dados.`);
        }
    }
    return erros;
}

window.abrirModalLance = function(bidId, origem, infoDestino, tipoOperacao = 'OUTBOUND') {
    const valor = prompt(`DAR LANCE PARA A CARGA:\n${origem} -> ${infoDestino}\n\nInforme o valor do frete (R$):`);
    if (!valor || isNaN(valor.replace(',','.'))) return;
    let sla = 0;
    if (tipoOperacao === 'OUTBOUND') {
        sla = prompt(`Qual o prazo de entrega (SLA em dias) para esta carga?`);
        if (!sla) return;
    }
    if (confirm(`Confirmar lance de R$ ${valor} ${tipoOperacao === 'OUTBOUND' ? 'com SLA de ' + sla + ' dias' : ''}?`)) { submeterLance(bidId, parseFloat(valor.replace(',','.')), parseInt(sla) || 0); }
}

/* ==========================================================
   ADITIVOS E DESPESAS EXTRAS (GESTOR)
   ========================================================== */
window.renderAditivos = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Aditivos Financeiros...</div>';

    try {
        const [viagens, aditivos] = await Promise.all([
            StorageManager.getViagens(),
            StorageManager.getAditivos()
        ]);

        const isGestor = ROLE_PERMISSIONS[CURRENT_USER.role].level >= 3;
        const formatBRL = (val) => Number(val).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

        // Filtra viagens ativas para o Dropdown (Apenas as que não foram entregues ou finalizadas financeiramente)
        const opcoesViagens = viagens
            .sort((a,b) => new Date(b.dataCriacao) - new Date(a.dataCriacao))
            .map(v => `<option value="${v.oe}|${v.transportadora}|${v.destinoUF}">OE: ${v.oe} - Transp: ${v.transportadora} (${v.destinoUF})</option>`)
            .join('');

        const pendentes = aditivos.filter(a => a.status === 'PENDENTE');
        const historico = aditivos.filter(a => a.status !== 'PENDENTE');

        // Monta Tabela de Pendentes (Tribunal de Aprovação)
        let rowsPendentes = pendentes.map(a => `
            <tr style="border-bottom:1px solid #333;">
                <td>
                    <strong style="color:var(--eletra-aqua);">${a.oe}</strong><br>
                    <span style="font-size:0.7rem; color:#888;">${a.transportadora}</span>
                </td>
                <td>
                    <span style="color:var(--eletra-orange); font-weight:bold;">${a.natureza}</span><br>
                    <span style="font-size:0.7rem; color:#aaa;">Sol: ${a.solicitante}</span>
                </td>
                <td>
                    <span style="color:#39FF14; font-weight:bold;">R$ ${formatBRL(a.valorPleiteado)}</span>
                </td>
                <td><span style="font-size:0.75rem; color:#ddd; font-style:italic;">"${a.justificativa}"</span></td>
                <td style="text-align:right;">
                    ${isGestor ? `
                    <button class="mark-btn btn-julgar-aditivo" data-id="${a.id_doc}" data-decisao="APROVADO" style="border-color:#39FF14; color:#39FF14; padding:4px 8px; font-size:0.65rem;">APROVAR</button>
                    <button class="mark-btn btn-julgar-aditivo" data-id="${a.id_doc}" data-decisao="REPROVADO" style="border-color:#FF3131; color:#FF3131; padding:4px 8px; font-size:0.65rem; margin-top:4px;">GLOSAR</button>
                    ` : `<span style="font-size:0.7rem; color:#888;">Aguardando Gestão</span>`}
                </td>
            </tr>
        `).join('');

        let rowsHistorico = historico.sort((a,b) => new Date(b.dataAvaliacao) - new Date(a.dataAvaliacao)).map(a => {
            const cor = a.status === 'APROVADO' ? '#39FF14' : '#FF3131';
            return `
            <tr style="border-bottom:1px solid #333;">
                <td><strong style="color:var(--eletra-aqua);">${a.oe}</strong></td>
                <td>${a.natureza}</td>
                <td>R$ ${formatBRL(a.valorPleiteado)}</td>
                <td><span style="color:${cor}; font-weight:bold; border:1px solid ${cor}; padding:2px 5px; border-radius:3px; font-size:0.7rem;">${a.status}</span></td>
                <td><span style="font-size:0.7rem; color:#aaa;">Por: ${a.avaliadoPor}</span></td>
            </tr>
            `;
        }).join('');

        const template = document.getElementById('tpl-aditivos');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-aditivos não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);
        
        const countBadge = clone.getElementById('ad-pendentes-count');
        if (countBadge) countBadge.textContent = pendentes.length;

        const selectViagem = clone.getElementById('ad-viagem');
        if (selectViagem) selectViagem.innerHTML += opcoesViagens;

        const tbodyPendentes = clone.getElementById('tbody-ad-pendentes');
        if (tbodyPendentes) tbodyPendentes.innerHTML = rowsPendentes || '<tr><td colspan="5" style="text-align:center; padding:20px;">Nenhum pleito pendente de aprovação.</td></tr>';

        const tbodyHistorico = clone.getElementById('tbody-ad-historico');
        if (tbodyHistorico) tbodyHistorico.innerHTML = rowsHistorico || '<tr><td colspan="5" style="text-align:center; padding:20px;">Nenhum histórico registado.</td></tr>';

        const wrapper = document.createElement('div');
        wrapper.appendChild(clone);
        
        wrapper.addEventListener('click', function(e) {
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

            if (e.target.closest('#btn-salvar-aditivo')) {
                window.salvarNovoAditivo();
                return;
            }

            const btnJulgar = e.target.closest('.btn-julgar-aditivo');
            if (btnJulgar) {
                window.julgarAditivo(btnJulgar.getAttribute('data-id'), btnJulgar.getAttribute('data-decisao'));
                return;
            }
        });

        container.appendChild(wrapper);
    } catch(e) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar aditivos.</div>';
    }
}

window.salvarNovoAditivo = async function() {
    const viagemData = document.getElementById('ad-viagem').value;
    const natureza = document.getElementById('ad-natureza').value;
    const valor = parseFloat(document.getElementById('ad-valor').value);
    const justificativa = document.getElementById('ad-justificativa').value.trim();
    if(!viagemData || !natureza || !valor || !justificativa) {
        notify("Preencha todos os campos obrigatórios (*)", "error");
        return;
    }
    if(justificativa.length < 15) {
        notify("A justificativa é muito curta. Descreva melhor.", "error");
        return;
    }
    const [oe, transp, uf] = viagemData.split('|');
    const payload = {
        oe: oe,
        transportadora: transp,
        destinoUF: uf,
        natureza: natureza,
        valorPleiteado: valor,
        justificativa: justificativa,
        solicitante: CURRENT_USER.name,
        status: 'PENDENTE',
        dataCriacao: new Date().toISOString()
    };
    if(!confirm(`Confirmar o envio deste pleito de R$ ${valor.toLocaleString('pt-BR')}?`)) return;
    const res = await StorageManager.saveAditivo(payload);
    if(res.success) {
        notify("Pleito registado e enviado para o Tribunal Financeiro!", "success");
        renderAditivos(document.getElementById('workspace'));
    }
}

window.julgarAditivo = async function(id_doc, decisao) {
    let justificativaGestor = "";
    if (decisao === 'REPROVADO') {
        justificativaGestor = prompt("Motivo da Glosa / Reprovação:");
        if (justificativaGestor === null || justificativaGestor.trim() === "") {
            notify("A justificação é obrigatória para glosas.", "error");
            return;
        }
    } else {
        if(!confirm("Aprovar este custo extra? O valor integrará a fatura da transportadora.")) return;
        justificativaGestor = "Aprovado conforme regras contratuais.";
    }

    const res = await StorageManager.updateAditivoTratativa(id_doc, decisao, justificativaGestor);
    if(res.success) {
        notify(`Aditivo ${decisao} com sucesso!`);
        renderAditivos(document.getElementById('workspace'));
    }
}