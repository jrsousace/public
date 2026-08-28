export const name = 'PLANEJAMENTO';
export function init() {
    console.log('Módulo PLANEJAMENTO inicializado');
}
/*BOTÃO CARGA DE PEDIDOS*/
window.renderCargaPedidos = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando formulário de coletas...</div>';
    if (!document.getElementById('lista-produtos-codigo')) {
        document.body.insertAdjacentHTML('beforeend', `
            <datalist id="lista-produtos-codigo"></datalist>
            <datalist id="lista-produtos-desc"></datalist>
        `);
    }
    await window.carregarDropdownOrigemCarga();
    if(typeof carregarDropdownProdutos === 'function') await carregarDropdownProdutos();
    // Checagem dos Pontos de Geolocalização habilitados (Hubs)
    const itinerariosDB = await StorageManager.getItinerarios();
    window.pontosLogisticosHabilitados = itinerariosDB.filter(i => i.isArmazem === true);
    // Monta a lista HTML de Hubs Logísticos dinamicamente
    window.opcoesHubsHtml = window.pontosLogisticosHabilitados.map(hub => 
        `<option value='${JSON.stringify(hub).replace(/'/g, "&#39;")}'>${hub.nomePonto} (${hub.cidadeUF})</option>`
    ).join('');
    window.opcoesHubsHtml += `<option value="OUTRO">Outro Endereço (Preencher Manualmente)</option>`;

    const pedidos = await StorageManager.getPedidosInbound();
    const meusPedidos = ROLE_PERMISSIONS[CURRENT_USER.role].level >= 3 ? pedidos : pedidos.filter(p => p.solicitanteId === CURRENT_USER.id);
    let rowsHtml = meusPedidos.map(p => {
        let corStatus = '#aaa';
        if(p.status === 'AGUARDANDO VALIDAÇÃO') corStatus = 'var(--eletra-orange)';
        if(p.status === 'OE DISPONÍVEL' || p.status === 'VALIDADO (PRONTO P/ ROTEIRIZAR)') corStatus = 'var(--eletra-aqua)';
        if(p.status === 'COLETA AGENDADA') corStatus = '#39FF14';
        if(p.status === 'RECUSADO') corStatus = '#FF3131';
        if(p.status === 'AGUARDANDO CORREÇÃO') corStatus = '#FFB020';
        let btnAcoes = '';
        if(p.status === 'AGUARDANDO VALIDAÇÃO' || p.status === 'AGUARDANDO CORREÇÃO' || p.status === 'RECUSADO') {
            btnAcoes = `
                <div style="display:flex; gap:5px; margin-top:5px;">
                    <button class="mark-btn btn-edit-cp" style="padding:3px 8px; font-size:0.65rem; border-color:var(--eletra-orange); color:var(--eletra-orange);" data-id="${p.id_doc}" title="Editar Solicitação"><i class="fa-solid fa-pen"></i> EDITAR</button>
                    <button class="mark-btn btn-del-cp" style="padding:3px 8px; font-size:0.65rem; border-color:#FF3131; color:#FF3131;" data-id="${p.id_doc}" title="Excluir Permanentemente"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;
        }
        let dataCriacao = p.timestamp ? new Date(p.timestamp).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}) : '-';
        let dataAtualizacao = p.dataAtualizacao ? new Date(p.dataAtualizacao).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}) : 
                              (p.dataCorrecao ? new Date(p.dataCorrecao).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}) : '-');
        let destinoStr = p.destinoLocal || '-';
        let destinoHtml = destinoStr;
        if(destinoStr.includes(' - ')) {
            let parts = destinoStr.split(' - ');
            destinoHtml = `<span style="font-weight:bold;">${parts[0]}</span><br><span style="font-size:0.7rem; color:#888;">${parts[1]}</span>`;
        } else if (destinoStr.includes('(')) {
            let parts = destinoStr.split('(');
            destinoHtml = `<span style="font-weight:bold;">${parts[0]}</span><br><span style="font-size:0.7rem; color:#888;">(${parts[1]}</span>`;
        }
        return `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td>
                <span style="font-size:0.65rem; background:#333; padding:2px 4px; border-radius:3px;">ID: ${p.inboundId || 'Antigo'}</span><br>
                <strong>${p.referenciaPrincipal}</strong><br>
                <span style="font-size:0.65rem; color:#888;">${p.tipo}</span>
            </td>
            <td><strong style="color:var(--eletra-aqua);">${p.fornecedorNome}</strong><br><span style="font-size:0.7rem; color:#888;">${p.coletaCidadeUF}</span></td>
            <td><div style="white-space:normal; line-height:1.3; max-width:180px; font-size:0.75rem;">${destinoHtml}</div></td>
            <td>${p.modal} <br><span style="font-size:0.7rem; color:#888;">${p.pesoKg} Kg | ${p.volumes} Vol(s)</span></td>
            <td>
                <span style="color:${corStatus}; font-weight:bold; font-size:0.7rem; border:1px solid ${corStatus}; padding:2px 5px; border-radius:3px;">${p.status}</span>
                ${p.logisticaObs ? `<div style="font-size:0.65rem; color:#aaa; margin-top:3px;">Motivo: ${p.logisticaObs}</div>` : ''}
            </td>
            <td><span style="font-size:0.7rem; color:#888;">${dataCriacao}</span></td>
            <td><span style="font-size:0.7rem; color:var(--eletra-orange);">${dataAtualizacao}</span></td>
            <td>${btnAcoes}</td>
        </tr>`;
    }).join('');

    window.meusPedidosCache = meusPedidos;

    const template = document.getElementById('tpl-carga-pedidos');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-carga-pedidos não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const countBadge = clone.getElementById('cp-count-badge');
    if (countBadge) countBadge.textContent = meusPedidos.length;
    
    const tbody = clone.getElementById('tbody-carga-pedidos');
    if (tbody) tbody.innerHTML = rowsHtml || '<tr><td colspan="8" style="text-align:center; padding:20px;">Nenhuma solicitação enviada.</td></tr>';

    const mainContainer = clone.getElementById('carga-pedidos-container');
    if (mainContainer) {
        mainContainer.addEventListener('click', function(e) {
            const tabBtn = e.target.closest('.tab-btn');
            if (tabBtn) {
                if (tabBtn.id === 'tab-btn-form') {
                    window.limparFormularioCarga();
                }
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

            if (e.target.closest('#btn-buscar-cep-origem')) {
                window.buscarCepPedido('origem'); return;
            }
            if (e.target.closest('#btn-buscar-cep-destino')) {
                window.buscarCepPedido('destino'); return;
            }
            if (e.target.closest('#btn-salvar-cp')) {
                window.salvarSolicitacaoGLPI(); return;
            }
            if (e.target.closest('#btn-importar-outbound')) {
                window.acionarImportacaoOutbound(); return;
            }

            const btnEdit = e.target.closest('.btn-edit-cp');
            if (btnEdit) {
                window.abrirCorrecaoInbound(btnEdit.getAttribute('data-id')); return;
            }
            const btnDel = e.target.closest('.btn-del-cp');
            if (btnDel) {
                window.excluirSolicitacaoInbound(btnDel.getAttribute('data-id')); return;
            }
        });

        mainContainer.addEventListener('input', function(e) {
            if (e.target.id === 'cp-forn-cnpj') {
                if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
                window.autoFillOrigemCarga(e.target, 'cnpj');
            } else if (e.target.id === 'cp-forn-nome') {
                window.autoFillOrigemCarga(e.target, 'nome');
            } else if (e.target.id === 'cp-valor') {
                if (typeof window.maskCurrencyBRL === 'function') window.maskCurrencyBRL(e.target);
            } else if (e.target.id === 'cp-ref-2' && document.getElementById('cp-tipo').value === 'SAC INBOUND') {
                if (typeof window.autoFillProdutoPedido === 'function') window.autoFillProdutoPedido(e.target);
            }
        });

        mainContainer.addEventListener('change', function(e) {
            if (e.target.id === 'cp-tipo') {
                window.mudarCamposDinamicosPedido();
            } else if (e.target.id === 'cp-destino-padrao') {
                window.preencherDestinoPadrao(e.target.value);
            }
        });

        mainContainer.addEventListener('focusout', function(e) {
            if (e.target.id === 'cp-cep-origem') {
                window.buscarCepPedido('origem');
            } else if (e.target.id === 'cp-cep-destino') {
                window.buscarCepPedido('destino');
            }
        });
    }
    
    container.appendChild(clone);

    document.getElementById('cp-destino-padrao').innerHTML = window.opcoesHubsHtml;
    if(document.getElementById('cp-destino-padrao').value) {
        preencherDestinoPadrao(document.getElementById('cp-destino-padrao').value);
    }
    mudarCamposDinamicosPedido();
}

// ==========================================================================
// AUTOCOMPLETE HÍBRIDO (FORNECEDORES + CLIENTES) PARA A ORIGEM DA CARGA
// ==========================================================================
window.origensCargaCache = [];
window.carregarDropdownOrigemCarga = async function() {
    const [fornecedores, clientes] = await Promise.all([
        StorageManager.getFornecedores(),
        StorageManager.getClientes()
    ]);

    const origens = [];
    const uniqueKeys = new Set();

    const addOrigem = (entidade, tipo) => {
        let cnpj = (entidade.cnpj || entidade.documento || '').replace(/\D/g, '');
        if (cnpj && (entidade.razao || entidade.razaoSocial) && !uniqueKeys.has(cnpj)) {
            origens.push({
                cnpj: cnpj,
                razao: entidade.razao || entidade.razaoSocial,
                tipo: tipo,
                cep: entidade.cep || '',
                rua: entidade.rua || '',
                numero: entidade.numero || '',
                bairro: entidade.bairro || '',
                cidade: entidade.cidade || '',
                uf: entidade.uf || '',
                contatoNome: (entidade.contatos && entidade.contatos.length > 0) ? entidade.contatos[0].nome : (entidade.contatoNome || ''),
                contatoTel: (entidade.contatos && entidade.contatos.length > 0) ? entidade.contatos[0].tel : (entidade.contatoTel || ''),
                contatoEmail: (entidade.contatos && entidade.contatos.length > 0) ? entidade.contatos[0].email : (entidade.contatoEmail || '')
            });
            uniqueKeys.add(cnpj);
        }
    };

    fornecedores.forEach(f => addOrigem(f, 'FORNECEDOR'));
    clientes.forEach(c => addOrigem(c, 'CLIENTE'));

    window.origensCargaCache = origens;

    let dataListCnpj = document.getElementById('lista-origens-carga-cnpj');
    if (!dataListCnpj) {
        dataListCnpj = document.createElement('datalist');
        dataListCnpj.id = 'lista-origens-carga-cnpj';
        document.body.appendChild(dataListCnpj);
    }
    dataListCnpj.innerHTML = origens.map(o => `<option value="${o.cnpj}">${o.razao} (${o.tipo})</option>`).join('');

    let dataListNome = document.getElementById('lista-origens-carga-nome');
    if (!dataListNome) {
        dataListNome = document.createElement('datalist');
        dataListNome.id = 'lista-origens-carga-nome';
        document.body.appendChild(dataListNome);
    }
    dataListNome.innerHTML = origens.map(o => `<option value="${o.razao}">${window.formatarCnpjVisual ? window.formatarCnpjVisual(o.cnpj) : o.cnpj} (${o.tipo})</option>`).join('');
};

window.autoFillOrigemCarga = function(inputElement, tipoBusca) {
    const valorDigitado = inputElement.value.trim().toUpperCase();
    const rawDigitado = inputElement.value.replace(/\D/g, '');
    const campoNome = document.getElementById('cp-forn-nome');
    const campoCnpj = document.getElementById('cp-forn-cnpj');

    let origemEncontrada = null;
    if (tipoBusca === 'cnpj' && rawDigitado.length >= 11) {
        origemEncontrada = window.origensCargaCache.find(o => o.cnpj === rawDigitado);
        if (origemEncontrada && campoNome) campoNome.value = origemEncontrada.razao;
    } else if (tipoBusca === 'nome' && valorDigitado.length > 3) {
        origemEncontrada = window.origensCargaCache.find(o => o.razao && o.razao.toUpperCase() === valorDigitado);
        if (origemEncontrada && campoCnpj) {
            campoCnpj.value = origemEncontrada.cnpj;
            if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(campoCnpj);
        }
    }

    if (origemEncontrada) {
        const cepInput = document.getElementById('cp-cep-origem');
        if (cepInput && origemEncontrada.cep) {
            cepInput.value = origemEncontrada.cep;
            document.getElementById('cp-rua-origem').value = origemEncontrada.rua || '';
            document.getElementById('cp-num-origem').value = origemEncontrada.numero || '';
            document.getElementById('cp-bairro-origem').value = origemEncontrada.bairro || '';
            document.getElementById('cp-cidade-origem').value = origemEncontrada.cidade || '';
            document.getElementById('cp-uf-origem').value = origemEncontrada.uf || '';
        }
        document.getElementById('cp-contato-nome').value = origemEncontrada.contatoNome || '';
        document.getElementById('cp-contato-tel').value = origemEncontrada.contatoTel || '';
        document.getElementById('cp-contato-email').value = origemEncontrada.contatoEmail || '';
    }
};

// Função para excluir uma solicitação de inbound (apenas as que estão em status que permitem exclusão)
window.excluirSolicitacaoInbound = async function(id_doc) {
    if(!confirm("ALERTA: Tem certeza que deseja excluir esta solicitação permanentemente? Esta ação não pode ser desfeita.")) return;
    try {
        await db.collection('pedidos_inbound').doc(id_doc).delete();
        notify("Solicitação excluída com sucesso.", "success");
        renderCargaPedidos(document.getElementById('workspace'));
    } catch(e) {
        console.error("Erro ao excluir:", e);
        notify("Erro ao excluir solicitação.", "error");
    }
}

// Quando clica no botão "CORRIGIR" na tabela
window.abrirCorrecaoInbound = function(id_doc) {
    const pedido = window.meusPedidosCache.find(p => p.id_doc === id_doc);
    if(!pedido) return;
    switchTab('cp-form');
    document.getElementById('cp-form-title').innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Editar Solicitação: ${pedido.inboundId || ''}`;
    const campoId = document.getElementById('cp-edit-id');
    campoId.value = pedido.id_doc || pedido.id; 
    campoId.dataset.status = pedido.status; 
    document.getElementById('cp-tipo').value = pedido.tipo;
    mudarCamposDinamicosPedido();
    setTimeout(() => {
        document.getElementById('cp-ref-1').value = pedido.referenciaDetalhe1 || '';
        if (pedido.tipo === 'COMPRA FOB') {
            document.getElementById('lista-pos-nf').innerHTML = '';
            if (pedido.documentosAnexos && pedido.documentosAnexos.length > 0) {
                pedido.documentosAnexos.forEach(doc => window.addLinhaPoNfCarga(doc.po, doc.nf, doc.arquivo));
            } else {
                window.addLinhaPoNfCarga(pedido.referenciaDetalhe2 || '', '');
            }
        } else {
            if(document.getElementById('cp-ref-2')) document.getElementById('cp-ref-2').value = pedido.referenciaDetalhe2 || '';
        }
    }, 100);
    document.getElementById('cp-forn-cnpj').value = pedido.fornecedorCnpj;
    document.getElementById('cp-forn-nome').value = pedido.fornecedorNome;
    document.getElementById('cp-cep-origem').value = pedido.coletaCep;
    let endParts = (pedido.coletaEndereco || '').split(' - ');
    let bairro = endParts[endParts.length - 1] || '';
    let comp = endParts.length === 3 ? endParts[1] : ''; 
    let ruaNum = (endParts[0] || '').split(', ');
    document.getElementById('cp-rua-origem').value = ruaNum[0] || '';
    document.getElementById('cp-num-origem').value = ruaNum[1] || '';
    if (document.getElementById('cp-comp-origem')) document.getElementById('cp-comp-origem').value = comp;
    document.getElementById('cp-bairro-origem').value = bairro;
    let cidUf = (pedido.coletaCidadeUF || '').split('/');
    document.getElementById('cp-cidade-origem').value = cidUf[0] || '';
    document.getElementById('cp-uf-origem').value = cidUf[1] || '';
    document.getElementById('cp-contato-nome').value = pedido.contatoNome || '';
    document.getElementById('cp-contato-tel').value = pedido.contatoTel || '';
    document.getElementById('cp-contato-email').value = pedido.contatoEmail || '';
    document.getElementById('cp-urgencia').value = pedido.urgencia;
    document.getElementById('cp-modal').value = pedido.modal;
    document.getElementById('cp-embalagem').value = pedido.embalagem;
    document.getElementById('cp-multivolumes').value = pedido.multiplosVolumes;
    document.getElementById('cp-qtd').value = pedido.volumes;
    document.getElementById('cp-peso').value = pedido.pesoKg;
        if(document.getElementById('cp-dim-c')) document.getElementById('cp-dim-c').value = '';
        if(document.getElementById('cp-dim-l')) document.getElementById('cp-dim-l').value = '';
        if(document.getElementById('cp-dim-a')) document.getElementById('cp-dim-a').value = '';
        if(document.getElementById('legenda-cp-obs')) document.getElementById('legenda-cp-obs').innerText = "INFORMAÇÕES ADICIONAIS (OBRIGATÓRIO*)";
        if(document.getElementById('cp-obs')) document.getElementById('cp-obs').placeholder = "Observações do pedido de compra Protheus";
    if (pedido.dimensoes) {
        let dims = pedido.dimensoes.split('x').map(d => d.trim());
        if (dims.length === 3) {
            document.getElementById('cp-dim-c').value = dims[0];
            document.getElementById('cp-dim-l').value = dims[1];
            document.getElementById('cp-dim-a').value = dims[2];
        } else if (dims.length > 0) {
            document.getElementById('cp-dim-c').value = dims[0];
        }
    }
    const valorInput = document.getElementById('cp-valor');
    valorInput.value = (pedido.valorMercadoria * 100).toString(); 
    window.maskCurrencyBRL(valorInput);
    document.getElementById('cp-fispq').value = pedido.fispq;
    document.getElementById('cp-fragil').value = pedido.fragil;
    document.getElementById('cp-obs').value = pedido.obs;
    const btn = document.getElementById('btn-salvar-cp');
    btn.innerHTML = `<i class="fa-solid fa-check"></i> SALVAR ALTERAÇÕES`;
    btn.style.borderColor = '#39FF14';
    btn.style.color = '#39FF14';
    notify("Modo de edição ativado.", "info");
}

// Função para salvar ou atualizar a solicitação de coleta, dependendo se está editando ou criando nova
window.salvarSolicitacaoGLPI = async function() {
    const campoId = document.getElementById('cp-edit-id');
    const editId = campoId ? campoId.value : '';
    const oldStatus = campoId ? campoId.dataset.status : '';
    const tipo = document.getElementById('cp-tipo').value;
    const ref1 = document.getElementById('cp-ref-1') ? document.getElementById('cp-ref-1').value.trim() : '';
    let ref2 = document.getElementById('cp-ref-2') ? document.getElementById('cp-ref-2').value.trim() : '';
    const fornCnpj = document.getElementById('cp-forn-cnpj').value.trim();
    const fornNome = document.getElementById('cp-forn-nome').value.trim();
    const cepOrigem = document.getElementById('cp-cep-origem').value.trim();
    const ruaOrigem = document.getElementById('cp-rua-origem').value.trim();
    const numOrigem = document.getElementById('cp-num-origem').value.trim();
    const compOrigem = document.getElementById('cp-comp-origem') ? document.getElementById('cp-comp-origem').value.trim() : '';
    const bairroOrigem = document.getElementById('cp-bairro-origem').value.trim();
    const cidadeOrigem = document.getElementById('cp-cidade-origem').value.trim();
    const ufOrigem = document.getElementById('cp-uf-origem').value.trim();
    const peso = document.getElementById('cp-peso').value;
    const qtd = document.getElementById('cp-qtd').value;
    const dimC = document.getElementById('cp-dim-c').value.trim();
    const dimL = document.getElementById('cp-dim-l').value.trim();
    const dimA = document.getElementById('cp-dim-a').value.trim();
    const dimensoesStr = (dimC && dimL && dimA) ? `${dimC}x${dimL}x${dimA}` : '';
    const valorSujo = document.getElementById('cp-valor').value;
    const valorLimpo = window.unmaskCurrencyBRL(valorSujo);
    const obs = document.getElementById('cp-obs').value.trim();
    
    if (tipo !== 'TRANSFERÊNCIA') {
        if(!fornCnpj || !fornNome || !cepOrigem || !ruaOrigem || !numOrigem || !compOrigem || !bairroOrigem || !cidadeOrigem || !ufOrigem || !peso || !qtd || !dimC || !dimL || !dimA || valorLimpo === 0 || !obs) {
            notify("Preencha todos os campos obrigatórios (*).", "error");
            return;
        }
    } else {
        if(!peso || !qtd || !dimC || !dimL || !dimA || valorLimpo === 0 || !obs) {
            notify("Preencha todos os campos obrigatórios de carga (*).", "error");
            return;
        }
    }

    const filePO = document.getElementById('cp-file-po') ? document.getElementById('cp-file-po').files[0] : null;
    const fileNF = document.getElementById('cp-file-nf') ? document.getElementById('cp-file-nf').files[0] : null;
    const fileXML = document.getElementById('cp-file-xml') ? document.getElementById('cp-file-xml').files[0] : null;
    const fileBoleto = document.getElementById('cp-file-boleto') ? document.getElementById('cp-file-boleto').files[0] : null;
    const fileNFEnt = document.getElementById('cp-file-nf-entrada') ? document.getElementById('cp-file-nf-entrada').files[0] : null;
    
    let statusAnexos = {
        po: filePO ? filePO.name : (editId ? 'Mantido Anterior' : 'Não Anexado'),
        nf: fileNF ? fileNF.name : (editId ? 'Mantido Anterior' : 'Não Anexado'),
        xml: fileXML ? fileXML.name : (editId ? 'Mantido Anterior' : 'Não Anexado'),
        boleto: fileBoleto ? fileBoleto.name : 'Não Anexado',
        nftransf: fileNFEnt ? fileNFEnt.name : 'Não Anexado'
    };
    
    let arrayHistorico = [];
    let refPrincipal = ref1;
    let multiDocs = [];
    
    if (tipo === 'SAC INBOUND') {
        refPrincipal = `SKU: ${ref2} (Doc: ${ref1})`;
        if (!ref1 || !ref2) { notify("Código SKU e Nº do Documento SAC são obrigatórios.", "error"); return; }
        if (!editId && !fileNF) { notify("O Anexo do Documento/NF SAC é obrigatório.", "error"); return; }
    } else if (tipo === 'COMPRA FOB') {
        const linhas = document.querySelectorAll('.linha-po-nf');
        let pos = [];
        linhas.forEach(linha => {
            let p = linha.querySelector('.inp-multi-po').value.trim();
            let n = linha.querySelector('.inp-multi-nf').value.trim();
            let fileInput = linha.querySelector('.inp-multi-file');
            let f = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0].name : (linha.dataset.file || '');
            if(p) {
                pos.push(p);
                multiDocs.push({ po: p, nf: n, arquivo: f });
            }
        });
        if (pos.length === 0) { notify("Adicione pelo menos um PO.", "error"); return; }
        ref2 = pos.join(' | ');
        refPrincipal = `PO: ${ref2} (${ref1})`;
    } else if (tipo === 'DEVOLUÇÃO') {
        refPrincipal = `NF Retorno: ${ref2} (Orig: ${ref1})`;
        if (!ref1 || !ref2) { notify("Os números da NF Original e da NF de Retorno são obrigatórios.", "error"); return; }
        if (!editId && !fileNFEnt) { notify("O Anexo da NF de Retorno é obrigatório para Devolução.", "error"); return; }
    } else if (tipo === 'AMOSTRA INBOUND') {
        refPrincipal = `AMOSTRA: ${ref1} (${ref2})`;
        if (!ref1 || !ref2) { notify("Referência e Centro de Custo/Área são obrigatórios.", "error"); return; }
    } else if (tipo === 'TRANSFERÊNCIA') {
        refPrincipal = ref1 ? `NF Transf: ${ref1}` : 'TRANSFERÊNCIA (SEM NF)';
        if (!editId && !fileNF) { notify("Anexo da NF de Transferência é obrigatório.", "error"); return; }
        if (!ref1) {
            arrayHistorico.push({
                data: new Date().toISOString(), usuario: 'Sistema', evento: 'IRREGULARIDADE: Transferência aberta sem apresentação de NF.'
            });
        }
    }

    const btnSalvar = document.getElementById('btn-salvar-cp');
    const textoBtnOriginal = btnSalvar.innerHTML;
    btnSalvar.innerHTML = '<i class="fa-solid fa-satellite-dish fa-beat"></i> VALIDANDO GEOLOCALIZAÇÃO...';
    btnSalvar.disabled = true;

    // --- 1. AVALIAÇÃO DA ORIGEM ---
    let origemCoords = null;
    let enderecoOrigemStr = "";
    let cidadeUFOrigemStr = "";
    let cepOrigemStr = "";
    
    if (tipo === 'TRANSFERÊNCIA') {
        let valOrigemHub = document.getElementById('cp-origem-transferencia').value;
        try {
            let hubObj = JSON.parse(valOrigemHub);
            
            // Corrige o bug de leitura de coordenadas do Hub
            let latO = hubObj.lat || hubObj.latitude || hubObj.Lat;
            let lngO = hubObj.lng || hubObj.longitude || hubObj.Lng;
            if(latO && lngO) origemCoords = { lat: parseFloat(latO), lng: parseFloat(lngO) };
            
            enderecoOrigemStr = hubObj.nomePonto;
            cidadeUFOrigemStr = hubObj.cidadeUF;
            cepOrigemStr = hubObj.cep || '';
        } catch(e) {
            notify("Erro ao identificar o Hub de Origem.", "error");
            btnSalvar.innerHTML = textoBtnOriginal; btnSalvar.disabled = false; return;
        }
    } else {
        enderecoOrigemStr = `${ruaOrigem}, ${numOrigem}${compOrigem ? ' - ' + compOrigem : ''} - ${bairroOrigem}`;
        cidadeUFOrigemStr = `${cidadeOrigem}/${ufOrigem}`;
        cepOrigemStr = cepOrigem;
        
        let origemBuscaGPS = `${cidadeOrigem}, ${ufOrigem}, Brasil`;
        origemCoords = await window.getLatLngFromAddress(origemBuscaGPS);
        if (!origemCoords) {
            // Em caso de falha de origem manual, deixa passar vazio para corrigir no ticket
            origemCoords = null; 
            notify(`Aviso: A geolocalização exata do fornecedor falhou. O Analista precisará ajustar o itinerário no ticket.`, "warning");
        }
    }

    // --- 2. AVALIAÇÃO DO DESTINO ---
    let destinoFinal = document.getElementById('cp-destino-padrao').value;
    let enderecoDestinoStr = '';
    let destinoCoords = null;
    
    if (destinoFinal !== 'OUTRO') {
        try {
            let hubObj = JSON.parse(destinoFinal);
            let ruaStr = hubObj.endereco || (hubObj.rua ? `${hubObj.rua}, ${hubObj.numero || 'S/N'} - ${hubObj.bairro}` : 'Endereço Base');
            enderecoDestinoStr = `${hubObj.nomePonto} - ${ruaStr}, ${hubObj.cidadeUF}`; 
            
            let latD = hubObj.lat || hubObj.latitude || hubObj.Lat;
            let lngD = hubObj.lng || hubObj.longitude || hubObj.Lng;
            
            if (latD && lngD) {
                destinoCoords = { lat: parseFloat(latD), lng: parseFloat(lngD) };
            } else {
                let destinoBuscaGPS = `${hubObj.cidadeUF}, Brasil`;
                destinoCoords = await window.getLatLngFromAddress(destinoBuscaGPS);
            }
        } catch(e) {
            notify("Erro ao decodificar destino do Itinerário.", "error");
            btnSalvar.innerHTML = textoBtnOriginal; btnSalvar.disabled = false; return;
        }
    } else {
        let cidDest = document.getElementById('cp-cidade-destino').value;
        let ufDest = document.getElementById('cp-uf-destino').value;
        let ruaD = document.getElementById('cp-rua-destino').value;
        let bairroD = document.getElementById('cp-bairro-destino').value;
        
        enderecoDestinoStr = `${ruaD}, ${bairroD} - ${cidDest}/${ufDest} (${document.getElementById('cp-cep-destino').value})`;
        
        let destinoBuscaGPS = `${ruaD}, ${cidDest}, ${ufDest}, Brasil`; 
        destinoCoords = await window.getLatLngFromAddress(destinoBuscaGPS);
        
        if(!destinoCoords) {
             let fallbackGps = `${cidDest}, ${ufDest}, Brasil`;
             destinoCoords = await window.getLatLngFromAddress(fallbackGps);
        }
    }
    
    if (!destinoCoords) {
        notify(`Não foi possível validar a geolocalização do destino.`, "error");
        btnSalvar.innerHTML = textoBtnOriginal; btnSalvar.disabled = false; return;
    }

    const payload = {
        tipo: tipo,
        referenciaPrincipal: refPrincipal,
        referenciaDetalhe1: ref1,
        referenciaDetalhe2: ref2,
        documentosAnexos: multiDocs.length > 0 ? multiDocs : null,
        fornecedorCnpj: fornCnpj,
        fornecedorNome: fornNome,
        coletaEndereco: enderecoOrigemStr,
        coletaCidadeUF: cidadeUFOrigemStr,
        coletaCep: cepOrigemStr,
        origemLatLng: origemCoords,
        contatoNome: document.getElementById('cp-contato-nome').value.trim(),
        contatoTel: document.getElementById('cp-contato-tel').value.trim(),
        contatoEmail: document.getElementById('cp-contato-email').value.trim(),
        destinoLocal: enderecoDestinoStr,
        destinoLatLng: destinoCoords,
        urgencia: document.getElementById('cp-urgencia').value,
        modal: document.getElementById('cp-modal').value,
        embalagem: document.getElementById('cp-embalagem').value,
        multiplosVolumes: document.getElementById('cp-multivolumes').value,
        volumes: parseInt(qtd),
        pesoKg: parseFloat(peso),
        dimensoes: dimensoesStr,
        valorMercadoria: parseFloat(valorLimpo),
        fispq: document.getElementById('cp-fispq').value,
        fragil: document.getElementById('cp-fragil').value,
        obs: obs,
        solicitanteId: CURRENT_USER.id,
        solicitanteNome: CURRENT_USER.name,
        anexos: statusAnexos
    };

    if(!confirm("Salvar esta solicitação na base de dados?")) {
        btnSalvar.innerHTML = textoBtnOriginal;
        btnSalvar.disabled = false;
        return;
    }

    btnSalvar.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> GRAVANDO NA NUVEM...';

    try {
        if (editId) {
            payload.status = (oldStatus === 'AGUARDANDO CORREÇÃO' || oldStatus === 'RECUSADO') ? 'CORRIGIDO' : 'AGUARDANDO VALIDAÇÃO';
            payload.logisticaObs = ''; 
            payload.dataAtualizacao = new Date().toISOString();
            
            arrayHistorico.push({
                data: new Date().toISOString(),
                usuario: CURRENT_USER.name,
                evento: 'Solicitação editada/atualizada pelo utilizador.'
            });

            for (let hist of arrayHistorico) {
                payload.historico = firebase.firestore.FieldValue.arrayUnion(hist);
                await StorageManager.updatePedidoInbound(editId, payload);
            }

            notify("Solicitação atualizada com sucesso!", "success");
            window.limparFormularioCarga(); 
            renderCargaPedidos(document.getElementById('workspace'));

        } else {
            payload.inboundId = await window.generateInboundID();
            payload.status = 'AGUARDANDO VALIDAÇÃO';
            payload.timestamp = new Date().toISOString();
            
            arrayHistorico.unshift({
                data: new Date().toISOString(),
                usuario: CURRENT_USER.name,
                evento: 'Solicitação original criada na fila.'
            });
            payload.historico = arrayHistorico;

            const res = await StorageManager.savePedidoInbound(payload);
            if(res.success) {
                notify(`Solicitação gerada! ID: ${payload.inboundId}`, "success");
                window.limparFormularioCarga(); 
                renderCargaPedidos(document.getElementById('workspace'));
            } else {
                throw new Error(res.msg);
            }
        }
    } catch(e) {
        console.error("Erro ao salvar solicitação:", e);
        notify("Erro ao gravar solicitação. Tente novamente.", "error");
        btnSalvar.innerHTML = textoBtnOriginal;
        btnSalvar.disabled = false;
    }
}

// Função para alterar os campos de referência e anexos dinamicamente conforme o tipo de solicitação selecionado
window.mudarCamposDinamicosPedido = function() {
    const tipo = document.getElementById('cp-tipo').value;
    const container = document.getElementById('container-dinamico-ref');
    const contPO = document.getElementById('cp-file-po') ? document.getElementById('cp-file-po').parentElement : null;
    const contNF = document.getElementById('cp-file-nf') ? document.getElementById('cp-file-nf').parentElement : null;
    const contXML = document.getElementById('cp-file-xml') ? document.getElementById('cp-file-xml').parentElement : null;
    const contBoleto = document.getElementById('cp-file-boleto') ? document.getElementById('cp-file-boleto').parentElement : null;
    const filePO = document.getElementById('cp-file-po');
    const fileNF = document.getElementById('cp-file-nf');
    const fileXML = document.getElementById('cp-file-xml');

    // Reset padrão visual
    if(contPO) contPO.style.display = 'block'; 
    if(contNF) contNF.style.display = 'block'; 
    if(contXML) contXML.style.display = 'block'; 
    if(contBoleto) contBoleto.style.display = 'block';
    if(filePO) filePO.required = false; 
    if(fileNF) fileNF.required = false; 
    if(fileXML) fileXML.required = false;

    const legObs = document.getElementById('legenda-cp-obs');
    const cpObs = document.getElementById('cp-obs');
    if(legObs) legObs.innerText = "INFORMAÇÕES ADICIONAIS (OBRIGATÓRIO*)";
    if(cpObs) cpObs.placeholder = "Observações do pedido de compra Protheus";

    if (tipo === 'COMPRA FOB') {
        container.innerHTML = `
            <div style="display:flex; gap:10px; width:100%; margin-bottom:10px;">
                <div style="flex:1;"><label>Tipo de Compra*</label><select id="cp-ref-1"><option value="NORMAL">NORMAL</option><option value="EMERGENCIAL">EMERGENCIAL</option></select></div>
            </div>
            <div id="container-multi-pos" style="background:#1A1D21; padding:10px; border:1px solid #333; border-radius:4px;">
                <label style="color:var(--eletra-orange); font-size:0.8rem; margin-bottom:5px; display:block;">Pedidos (PO) e Notas Fiscais (NF)*</label>
                <div id="lista-pos-nf"></div>
                <button type="button" class="mark-btn" style="border-color:#aaa; color:#aaa; font-size:0.7rem; padding:4px 8px; margin-top:5px;" onclick="window.addLinhaPoNfCarga()"><i class="fa-solid fa-plus"></i> Adicionar PO/NF</button>
            </div>
        `;
        if(contPO) contPO.querySelector('label').innerText = 'Pedido de Compra (PDF) - Opcional';
        if(contNF) contNF.querySelector('label').innerText = 'Nota Fiscal (PDF) - Opcional';
        if(contXML) contXML.querySelector('label').innerText = 'XML da NF (.xml) - Opcional';
        if (document.getElementById('cont-file-nf-entrada')) document.getElementById('cont-file-nf-entrada').style.display = 'none';

        window.addLinhaPoNfCarga = function(po = '', nf = '', arquivo = '') {
            const list = document.getElementById('lista-pos-nf');
            if (!list) return;
            const div = document.createElement('div');
            div.className = 'linha-po-nf';
            div.dataset.file = arquivo || '';
            div.style.cssText = "display:flex; gap:5px; margin-bottom:5px; align-items:center;";
            div.innerHTML =`
                <input type="text" class="inp-multi-po" placeholder="PO (Obrigatório)*" value="\${po}" style="flex:1; background:#0B0E11; border:1px solid #444; color:white; padding:5px; font-size:0.8rem;">
                <input type="text" class="inp-multi-nf" placeholder="NF (Opcional)" value="\${nf}" style="flex:1; background:#0B0E11; border:1px solid #444; color:white; padding:5px; font-size:0.8rem;">
                <div style="display:flex; align-items:center; gap:5px; flex:1;">
                    <input type="file" class="inp-multi-file" accept=".pdf, image/*" style="width:100%; font-size:0.7rem; color:white; background:#0B0E11; border:1px solid #444; padding:3px;" title="\${arquivo || 'Anexar documento'}">
                    \${arquivo ? \`<button type="button" onclick="window.abrirAnexo('\${arquivo}')" class="mark-btn" style="border-color:#00D4FF; color:#00D4FF; padding:3px 6px; font-size:0.7rem;" title="Ler arquivo anexado"><i class="fa-solid fa-eye"></i></button>\` : ''}
                </div>
                <button type="button" onclick="if(document.querySelectorAll('.linha-po-nf').length > 1) this.parentElement.remove()" style="background:none; border:none; color:#FF3131; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>
            `;
            list.appendChild(div);
        };
        setTimeout(() => window.addLinhaPoNfCarga(), 50);
    } 
    else if (tipo === 'SAC INBOUND') {
        container.innerHTML = `
            <div style="display:flex; gap:10px; width:100%;">
                <div style="flex:1;"><label>Código SKU*</label><input type="text" id="cp-ref-2" list="lista-produtos-codigo" placeholder="Obrigatório" oninput="autoFillProdutoPedido(this)"></div>
                <div style="flex:1;"><label>Nº NF / Ticket SAC*</label><input type="text" id="cp-ref-1" placeholder="Obrigatório"></div>
            </div>
        `;
        if(contPO) contPO.style.display = 'none'; 
        if(contXML) contXML.style.display = 'none'; 
        if(contBoleto) contBoleto.style.display = 'none'; 
        if(contNF) contNF.querySelector('label').innerText = 'Anexo NF / Docto SAC (Obrigatório)*';
        if(fileNF) fileNF.required = true;
        if (document.getElementById('cont-file-nf-entrada')) document.getElementById('cont-file-nf-entrada').style.display = 'none';
    } 
    else if (tipo === 'DEVOLUÇÃO') {
        container.innerHTML = `
            <div style="display:flex; gap:10px; width:100%;">
                <div style="flex:1;"><label>Nº NF Saída (Original)*</label><input type="text" id="cp-ref-1" placeholder="Obrigatório"></div>
                <div style="flex:1;"><label>Nº NF Retorno*</label><input type="text" id="cp-ref-2" placeholder="Obrigatório"></div>
            </div>
        `;
        if(contPO) contPO.style.display = 'none';
        if(contXML) contXML.style.display = 'none';
        if(contBoleto) contBoleto.style.display = 'none';
        if(contNF) contNF.querySelector('label').innerText = 'Anexo NF Original (Opcional)';
        if(fileNF) fileNF.required = false;
        if (contNF && !document.getElementById('cp-file-nf-entrada')) {
            contNF.insertAdjacentHTML('afterend', `<div class="form-row-col" id="cont-file-nf-entrada"><label>Anexo NF Retorno (Obrigatório)*</label><input type="file" id="cp-file-nf-entrada" accept=".pdf" style="background:#0B0E11; border:1px solid #333; padding:5px; color:white;" required></div>`);
        } else if (document.getElementById('cont-file-nf-entrada')) {
            document.getElementById('cont-file-nf-entrada').style.display = 'block';
            document.getElementById('cont-file-nf-entrada').querySelector('label').innerText = 'Anexo NF Retorno (Obrigatório)*';
            document.getElementById('cp-file-nf-entrada').required = true;
        }
    }
    else if (tipo === 'AMOSTRA INBOUND') {
        container.innerHTML = `
            <div style="display:flex; gap:10px; width:100%;">
                <div style="flex:1;"><label>Referência da Amostra*</label><input type="text" id="cp-ref-1" placeholder="Ex: Projeto Medidor X"></div>
                <div style="flex:1;"><label>Centro de Custo / Área*</label><input type="text" id="cp-ref-2" placeholder="Ex: P&D"></div>
            </div>
        `;
        if(contPO) contPO.querySelector('label').innerText = 'Documento Anexo (PDF) - Opcional';
        if(contNF) contNF.querySelector('label').innerText = 'Nota Fiscal (PDF) - Opcional';
        if(contXML) contXML.style.display = 'none';
        if(contBoleto) contBoleto.style.display = 'none';
        if(document.getElementById('cont-file-nf-entrada')) document.getElementById('cont-file-nf-entrada').style.display = 'none';
    }
    else if (tipo === 'TRANSFERÊNCIA') {
        container.innerHTML = `
            <div style="display:flex; gap:10px; width:100%;">
                <div style="flex:1;"><label>Nota de Transferência</label><input type="text" id="cp-ref-1" placeholder="Opcional (Gera irregularidade se vazio)"></div>
            </div>
            <div style="margin-top:10px; background:rgba(57, 255, 20, 0.1); border:1px solid #39FF14; padding:10px; border-radius:4px;">
                <label style="color:#39FF14;">Ponto de Origem (Bloqueado p/ Hubs)*</label>
                <select id="cp-origem-transferencia" style="width:100%; padding:8px; background:#0B0E11; border:1px solid #333; color:white;">
                    ${window.opcoesHubsHtml.replace('<option value="OUTRO">Outro Endereço (Preencher Manualmente)</option>', '')}
                </select>
                <p style="font-size:0.7rem; color:#aaa; margin-top:5px;">Para transferências, a origem é restrita à nossa malha de pontos cadastrados no módulo de Itinerários.</p>
            </div>
        `;
        const fieldsForn = document.querySelectorAll('#cp-forn-cnpj, #cp-forn-nome, #cp-cep-origem, #cp-rua-origem, #cp-num-origem, #cp-bairro-origem, #cp-cidade-origem, #cp-uf-origem');
        fieldsForn.forEach(f => {
            if(f && f.parentElement) f.parentElement.style.display = 'none';
        });
        if(contPO) contPO.style.display = 'none';
        if(contXML) contXML.style.display = 'none';
        if(contBoleto) contBoleto.style.display = 'none';
        if(document.getElementById('cont-file-nf-entrada')) document.getElementById('cont-file-nf-entrada').style.display = 'none';
        if(contNF) contNF.querySelector('label').innerText = 'Anexo NF Transferência (Obrigatório)*';
        if(fileNF) fileNF.required = true;
    }
}

// Função para mostrar ou esconder os campos de destino manualmente quando a opção "Outro Endereço" é selecionada no dropdown de destino
// Função para mostrar ou esconder os campos de destino manualmente e popular o card com o endereço oficial do Itinerário
window.preencherDestinoPadrao = function(valor) {
    const manualContainer = document.getElementById('container-destino-manual');
    const oficialContainer = document.getElementById('container-destino-oficial');
    const txtOficial = document.getElementById('txt-destino-oficial');

    if (valor === 'OUTRO') {
        manualContainer.style.display = 'block';
        oficialContainer.style.display = 'none';
    } else if (valor) {
        manualContainer.style.display = 'none';
        document.getElementById('cp-cep-destino').value = '';
        
        try {
            let hubObj = JSON.parse(valor);
            
            // 1. Mágica do Endereço: Junta Rua, Num e Bairro se o campo unificado "endereco" não existir
            let ruaStr = hubObj.endereco || (hubObj.rua ? `${hubObj.rua}, ${hubObj.numero || 'S/N'} - ${hubObj.bairro}` : 'Endereço não cadastrado');
            let enderecoCompleto = `${ruaStr}, ${hubObj.cidadeUF} - CEP: ${hubObj.cep || 'N/A'}`;
            
            // 2. Garantia Visual de Geolocalização para o Operador
            let geoInfo = (hubObj.lat && hubObj.lng) 
                ? `<br><span style="color:#39FF14; font-size:0.75rem;"><i class="fa-solid fa-satellite-dish"></i> Coordenadas Satélite: Lat ${hubObj.lat}, Lng ${hubObj.lng}</span>`
                : `<br><span style="color:#FF3131; font-size:0.75rem;"><i class="fa-solid fa-triangle-exclamation"></i> Sem coordenadas no cadastro do Itinerário!</span>`;
            
            txtOficial.innerHTML = `${enderecoCompleto}${geoInfo}`;
            oficialContainer.style.display = 'block';
        } catch (e) {
            console.error("Erro ao decodificar dados do Hub para exibição", e);
            oficialContainer.style.display = 'none';
        }
    } else {
        manualContainer.style.display = 'none';
        oficialContainer.style.display = 'none';
    }
}

// Função para buscar o endereço completo a partir do CEP utilizando a API ViaCEP e preencher os campos de destino automaticamente
window.buscarCepPedido = async function(fluxo) {
    let cepInput = document.getElementById(`cp-cep-${fluxo}`);
    let cep = cepInput.value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    document.getElementById(`cp-rua-${fluxo}`).value = "Buscando...";
    try {
        let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        let data = await response.json();
        if (!data.erro) {
            document.getElementById(`cp-rua-${fluxo}`).value = data.logradouro || '';
            document.getElementById(`cp-bairro-${fluxo}`).value = data.bairro || '';
            document.getElementById(`cp-cidade-${fluxo}`).value = data.localidade || '';
            document.getElementById(`cp-uf-${fluxo}`).value = data.uf || '';
            notify("Endereço preenchido!", "success");
        } else {
            document.getElementById(`cp-rua-${fluxo}`).value = "";
            notify("CEP não encontrado.", "error");
        }
    } catch (e) {
        console.error(e);
    }
}

/* BOTÃO CONSOLIDAÇÃO DE CARGAS (SERVICE DESK ESTILO GLPI) INBOUND + OUTBOUND*/
window.renderConsolidacaoCarga = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Sincronizando Service Desk Logístico...</div>';
    
    try {
        // 1. Busca simultânea nas duas coleções
        const snapIn = await db.collection('pedidos_inbound').get();
        const snapOut = await db.collection('pedidos_outbound').get();
        
        let inboundPedidos = snapIn.docs.map(doc => ({ id_doc: doc.id, fluxo: 'INBOUND', ...doc.data() }));
        let outboundPedidos = snapOut.docs.map(doc => ({ id_doc: doc.id, fluxo: 'OUTBOUND', ...doc.data() }));
        
        // 2. Unifica tudo no Cache Global da Consolidação
        window.pedidosInboundCache = [...inboundPedidos, ...outboundPedidos];
        
        // 3. Filtro de Segurança: Remove o que já virou OE ou foi cancelado para não poluir a memória
        window.pedidosInboundCache = window.pedidosInboundCache.filter(p => 
            p.status !== 'ROTEIRIZADO (O.E. GERADA)' && 
            p.status !== 'CANCELADO'
        );
        
        // 4. Aciona a renderização da tela que já corrigimos anteriormente
        if (typeof window.gerarTelaConsolidacao === 'function') {
            window.gerarTelaConsolidacao(container);
        } else {
            notify("Erro estrutural: Função gerarTelaConsolidacao não encontrada.", "error");
        }
        
    } catch (e) {
        console.error("Erro ao carregar a consolidação de cargas:", e);
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar os pedidos. Verifique a conexão com o banco de dados.</div>';
    }
}
// Função para gerar a tela de triagem e roteirização de cargas, dividida em abas, com base nos pedidos de inbound carregados na memória
window.gerarTelaConsolidacao = function(container) {
    const pendentes = window.pedidosInboundCache.filter(p => p.status === 'AGUARDANDO VALIDAÇÃO' || p.status === 'AGUARDANDO ROTEIRIZAÇÃO' || p.status === 'CORRIGIDO' || p.status === 'NA CONSOLIDAÇÃO');
    const validados = window.pedidosInboundCache.filter(p => p.status === 'VALIDADO (PRONTO P/ ROTEIRIZAR)');

    let rowsTriagem = pendentes.map(p => {
        const isOut = p.fluxo === 'OUTBOUND';
        const corFluxo = isOut ? 'var(--eletra-orange)' : 'var(--eletra-aqua)';
        const labelFluxo = isOut ? 'VENDA / OUT' : 'COLETA / IN';
        
        let idVisor = isOut ? (p.outboundId || p.id_doc) : (p.inboundId || p.id_doc);
        let nfText = p.notasFiscais ? p.notasFiscais : 'Aguardando Faturamento';
        if (!isOut && p.documentosAnexos && p.documentosAnexos.length > 0) {
            let nfsExtract = p.documentosAnexos.map(d => d.nf).filter(n => n).join(', ');
            if (nfsExtract) nfText = nfsExtract;
        }
        let pedidoNF = `<strong>Ped: ${p.referenciaPrincipal || p.outboundId || '-'}</strong><br><span style="font-size:0.7rem; color:#00D4FF;">NF: ${nfText}</span>`;
        if (p.dimensoes) {
            pedidoNF += `<br><span style="font-size:0.65rem; color:#aaa;">Dim: ${p.dimensoes}</span>`;
        } else if (p.volumesERP) {
            pedidoNF += `<br><span style="font-size:0.65rem; color:#aaa;">Vol ERP: ${p.volumesERP}</span>`;
        }
        
        let contatoHtml = (p.contatoNome || p.contatoTel) ? `<br><span style="font-size:0.65rem; color:#ccc;"><i class="fa-solid fa-address-book"></i> Contato: ${p.contatoNome || ''} ${p.contatoTel || ''}</span>` : '';
        // CORREÇÃO DA DATA: Parsing seguro para DD-MM-AA
        let dataPrev = '-';
        if (p.dtSugeridaEntrega) {
            try {
                // Tenta extrair a data independentemente se tem 'T' ou barras/traços
                let d = new Date(p.dtSugeridaEntrega);
                // Ajuste de fuso caso a data venha como ISO puro
                d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
                
                let dia = String(d.getDate()).padStart(2, '0');
                let mes = String(d.getMonth() + 1).padStart(2, '0');
                let ano = String(d.getFullYear()).slice(-2);
                
                if (dia !== 'NaN') {
                    dataPrev = `${dia}-${mes}-${ano}`;
                } else {
                    // Fallback para o comportamento original caso falhe o objeto Date
                    let dataPura = p.dtSugeridaEntrega.split('T')[0];
                    let pts = dataPura.split('-');
                    if (pts.length === 3) dataPrev = `${pts[2]}-${pts[1]}-${pts[0].slice(-2)}`;
                    else dataPrev = p.dtSugeridaEntrega;
                }
            } catch(e) {
                dataPrev = p.dtSugeridaEntrega;
            }
        }
        let previsaoStr = `<span style="font-size:0.8rem; color:var(--eletra-orange); font-weight:bold;">${dataPrev}</span>`;

        let origemStr = isOut ? "CD Eletra (Itaitinga)" : `<strong>${p.fornecedorNome}</strong><br><span style="font-size:0.7rem; color:#888;">${p.coletaCidadeUF || '-'}${contatoHtml}</span>`;
        let destinoStr = isOut ? `<strong>${p.clienteNome}</strong><br><span style="font-size:0.7rem; color:#888;">${p.entregaCidadeUF || '-'}${contatoHtml}</span>` : `<span style="font-size:0.75rem;">${p.destinoLocal || '-'}</span>`;
        
        return `
            <tr style="border-bottom:1px solid #333;" class="row-hover">
                <td><span style="font-size:0.7rem; color:${corFluxo}; font-weight:bold; border:1px solid ${corFluxo}; padding:2px 4px; border-radius:3px;">${labelFluxo}</span></td>
                <td><span style="font-size:0.85rem; color:white; font-weight:bold;">${idVisor}</span></td>
                <td><span style="font-size:0.8rem; color:#fff;">${pedidoNF}</span></td>
                <td>${origemStr}</td>
                <td>${destinoStr}</td>
                <td style="text-align:center;">${previsaoStr}</td>
                <td style="text-align:center;">
                    <button class="mark-btn btn-ticket-analise" data-id="${p.id_doc}" data-fluxo="${isOut ? 'OUTBOUND' : 'INBOUND'}" style="padding:5px 10px; font-size:0.7rem; border-color:var(--eletra-orange); color:var(--eletra-orange);">
                        <i class="fa-solid fa-magnifying-glass"></i> ANALISAR
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    if(pendentes.length === 0) rowsTriagem = `<tr><td colspan="7" style="text-align:center; padding:20px; color:#39FF14;"><i class="fa-circle-check fa-solid"></i> Fila de triagem limpa!</td></tr>`;

    let rowsValidados = validados.map(p => {
        // Formato de data DD-MM-AA para previsão
        let dataPrevValidados = '-';
        if (p.dtSugeridaEntrega) {
            let dataPura = p.dtSugeridaEntrega.split('T')[0];
            let pts = dataPura.split('-');
            if (pts.length === 3) dataPrevValidados = `${pts[2]}-${pts[1]}-${pts[0].slice(-2)}`;
            else dataPrevValidados = p.dtSugeridaEntrega;
        }
        
        let nfText = p.notasFiscais ? p.notasFiscais : 'Aguardando Faturamento';
        if (p.fluxo !== 'OUTBOUND' && p.documentosAnexos && p.documentosAnexos.length > 0) {
            let nfsExtract = p.documentosAnexos.map(d => d.nf).filter(n => n).join(', ');
            if (nfsExtract) nfText = nfsExtract;
        }
        
        let contatoHtml = (p.contatoNome || p.contatoTel) ? `<br><span style="font-size:0.65rem; color:#ccc;"><i class="fa-solid fa-address-book"></i> Contato: ${p.contatoNome || ''} ${p.contatoTel || ''}</span>` : '';
        let dimensaoHtml = p.dimensoes ? `<br><span style="font-size:0.65rem; color:#00D4FF;">Dim: ${p.dimensoes}</span>` : '';
        
        return `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td style="padding:10px;"><input type="checkbox" class="chk-consolidar" value="${p.id_doc}" data-json='${JSON.stringify(p).replace(/'/g, "&#39;")}' style="transform: scale(1.3); cursor:pointer;" onchange="window.toggleAllConsolidacaoCheck(this)"></td>
            <td><span style="font-size:0.85rem; color:var(--eletra-aqua); font-weight:bold;">${p.inboundId || p.outboundId || p.id_doc}</span></td>
            <td><span style="font-size:0.65rem; background:#333; padding:2px 4px; border-radius:3px;">${p.tipo}</span><br><strong>Ped: ${p.referenciaPrincipal || p.outboundId || '-'}</strong><br><span style="font-size:0.7rem; color:#00D4FF;">NF: ${nfText}</span></td>
            <td><strong style="color:var(--eletra-orange);">${p.fornecedorNome || p.origemLocal || 'CD Eletra'}</strong><br><span style="font-size:0.7rem; color:#888;">${p.coletaCidadeUF || '-'}${p.fluxo !== 'OUTBOUND' ? contatoHtml : ''}</span></td>
            <td><span style="font-size:0.75rem;">${p.destinoLocal ? p.destinoLocal.substring(0, 25) + '...' : '-'}${p.fluxo === 'OUTBOUND' ? contatoHtml : ''}</span></td>
            <td style="text-align:center;"><span style="font-size:0.8rem; color:var(--eletra-orange); font-weight:bold;">${dataPrevValidados}</span></td>
            <td><span style="font-size:0.75rem; color:var(--eletra-orange); font-weight:bold;">${p.modal || 'VOL'}</span><br><span style="font-size:0.7rem; color:#888;">${p.pesoKg} Kg | ${p.volumes} Vol(s)</span>${dimensaoHtml}</td>
        </tr>
        `;
    }).join('');

    if(validados.length === 0) rowsValidados = `<tr><td colspan="6" style="text-align:center; padding:20px;">Nenhuma carga aguardando roteirização.</td></tr>`;

    const template = document.getElementById('tpl-consolidacao-carga');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-consolidacao-carga não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const btnTabTriagem = clone.getElementById('btn-tab-triagem');
    if (btnTabTriagem) btnTabTriagem.innerHTML = `1. TRIAGEM (${pendentes.length})`;
    
    const btnTabMilkrun = clone.getElementById('btn-tab-milkrun');
    if (btnTabMilkrun) btnTabMilkrun.innerHTML = `2. ROTEIRIZAÇÃO (${validados.length})`;
    
    const tbodyTriagem = clone.getElementById('tbody-triagem');
    if (tbodyTriagem) tbodyTriagem.innerHTML = rowsTriagem;
    
    const tbodyRoteirizacao = clone.getElementById('tbody-roteirizacao');
    if (tbodyRoteirizacao) tbodyRoteirizacao.innerHTML = rowsValidados;

    const oldModalTicket = document.getElementById('modal-ticket');
    if (oldModalTicket) oldModalTicket.remove();
    
    const wrapper = document.createElement('div');
    
    const mainContainer = clone.getElementById('consolidacao-container');
    const modalContainer = clone.getElementById('modal-ticket');
    
    if (mainContainer) {
        wrapper.appendChild(mainContainer);
    }
    
    if (modalContainer) {
        wrapper.appendChild(modalContainer);
    }
    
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

        if (e.target.closest('#btn-atualizar-consolidacao')) {
            window.renderConsolidacaoCarga(document.getElementById('workspace'));
            return;
        }

        if (e.target.closest('#btn-enviar-roteirizador')) {
            window.enviarParaRoteirizador();
            return;
        }

        if (e.target.closest('#chk-all-consolidacao')) {
            window.toggleAllConsolidacao(e.target.closest('#chk-all-consolidacao'));
            return;
        }

        const btnTicketAnalise = e.target.closest('.btn-ticket-analise');
        if (btnTicketAnalise) {
            const id = btnTicketAnalise.getAttribute('data-id');
            const fluxo = btnTicketAnalise.getAttribute('data-fluxo');
            if (fluxo === 'OUTBOUND') window.abrirTicketOutbound(id);
            else window.abrirTicketInbound(id);
            return;
        }

        if (e.target.closest('#btn-fechar-ticket')) {
            window.fecharTicket();
            return;
        }

        const btnGeo = e.target.closest('#btn-revalidar-geo');
        if (btnGeo) {
            if (btnGeo.getAttribute('data-action') === 'revalidarGeoTicketAtual') {
                 window.revalidarGeoTicketAtual();
            } else if (btnGeo.getAttribute('data-action') === 'abrirSelecaoItinerarioTicket') {
                 window.abrirSelecaoItinerarioTicket();
            }
            return;
        }

        if (e.target.closest('#btn-add-sku-ticket')) {
            window.addSKUTicket();
            return;
        }

        const btnRemoveSku = e.target.closest('.btn-remove-sku');
        if (btnRemoveSku) {
            window.removerSKUTicket(btnRemoveSku.getAttribute('data-idx'));
            return;
        }

        if (e.target.closest('#btn-acionar-recusado')) {
            window.acionarTicket('RECUSADO', e.target.closest('#btn-acionar-recusado')); return;
        }
        if (e.target.closest('#btn-acionar-corrigir')) {
            window.acionarTicket('AGUARDANDO CORREÇÃO', e.target.closest('#btn-acionar-corrigir')); return;
        }
        if (e.target.closest('#btn-acionar-validado')) {
            window.acionarTicket('VALIDADO (PRONTO P/ ROTEIRIZAR)', e.target.closest('#btn-acionar-validado')); return;
        }
    });

    wrapper.addEventListener('change', function(e) {
        if (e.target.id === 'tk-edit-data-out') {
            window.marcarDataEditadaTicketOut();
        }
    });
    
    container.appendChild(wrapper);
    
    window.toggleAllConsolidacaoCheck = function(el) {
        const chkAll = document.getElementById('chk-all-consolidacao');
        if (chkAll && !el.checked) {
            chkAll.checked = false;
        }
    }
}

window.abrirTicketOutbound = async function(id_doc) {
    const pedido = window.pedidosInboundCache.find(p => p.id_doc === id_doc);
    if(!pedido) return;
    ticketAbertoAtual = pedido;

    // Garante que o Datalist para o Autofill existe no DOM
    if (!document.getElementById('lista-produtos-desc')) {
        document.body.insertAdjacentHTML('beforeend', `<datalist id="lista-produtos-desc"></datalist>`);
    }
    // Força o carregamento dos produtos do Firebase se ainda não estiverem na memória
    if(typeof carregarDropdownProdutos === 'function' && (!window.produtosBaseData || window.produtosBaseData.length === 0)) {
        carregarDropdownProdutos();
    }

    if (!ticketAbertoAtual.skusList) ticketAbertoAtual.skusList = [];

    document.getElementById('tk-titulo').innerText = `Análise de Pedido: ${pedido.id_doc} (${pedido.status})`;
    document.getElementById('tk-label-1').innerText = "Cliente Destino:";
    document.getElementById('tk-cnpj').innerHTML = `<span style="color:white; font-size:1rem; font-weight:bold;">${pedido.clienteNome}</span><br><span style="color:#aaa; font-size:0.8rem;">CNPJ: ${pedido.clienteCNPJ}</span>`;
    
    document.getElementById('tk-label-2').innerText = "Morada de Entrega (Mapeada):";
    document.getElementById('tk-end').innerHTML = pedido.isMapeadoGeo 
        ? `<span style="color:#39FF14;"><i class="fa-solid fa-location-dot"></i> ${pedido.destinoLocal}</span><br><span style="font-size:0.75rem; color:#ccc;">${pedido.entregaCidadeUF}</span>` 
        : `<span style="color:#FF3131;"><i class="fa-solid fa-triangle-exclamation"></i> Endereço não vinculado ao mapa</span>`;

    // Função interna que refaz a tabela e SOMA os paletes
    window.renderSKUsTicket = function() {
        let totalPaletes = 0;
        let trs = ticketAbertoAtual.skusList.map((s, i) => {
            totalPaletes += parseFloat(s.paletes || 0);
            return `
            <tr style="border-bottom:1px solid #333;">
                <td style="padding:4px; color:white;">${s.sku}</td>
                <td style="padding:4px; color:var(--eletra-orange); font-weight:bold;">${s.qtd} Un</td>
                <td style="padding:4px; color:#39FF14; font-weight:bold;">${parseFloat(s.paletes || 0).toFixed(2)} Plt</td>
                <td style="padding:4px; text-align:right;"><button class="btn-remove-sku" data-idx="${i}" style="background:none; border:none; color:#FF3131; cursor:pointer;"><i class="fa-solid fa-trash"></i></button></td>
            </tr>
        `}).join('');
        
        // Atualiza a variável master que valida a Volumetria Real (Épico 1)
        ticketAbertoAtual.volumes = totalPaletes;
        let elTotal = document.getElementById('tk-volumetria-total');
        if(elTotal) elTotal.innerText = `${totalPaletes.toFixed(2)} Paletes Totais`;

        return `
            <table style="width:100%; font-size:0.75rem; margin-bottom:10px;">
                <thead><tr style="color:#aaa; border-bottom:1px dashed #444;"><th style="text-align:left;">SKU / Produto</th><th style="text-align:left;">Qtd</th><th style="text-align:left;">Paletes</th><th></th></tr></thead>
                <tbody>${trs || '<tr><td colspan="4" style="text-align:center; padding:10px; color:#555;">Nenhum SKU listado.</td></tr>'}</tbody>
            </table>
        `;
    };

    document.getElementById('tk-destino').innerHTML = `
        <label style="color:#aaa; font-size:0.8rem; display:block; margin-bottom:5px;">Data Prevista de Entrega (Editável):</label>
        <input type="date" id="tk-edit-data-out" value="${pedido.dtSugeridaEntrega}" 
               style="background:#0B0E11; border:1px solid var(--eletra-orange); color:white; padding:8px; border-radius:4px; width:100%; margin-bottom:15px;"
               >

        <div style="border:1px solid #333; background:#0B0E11; border-radius:4px; padding:10px; margin-bottom:15px;">
            <label style="color:#aaa; font-size:0.8rem; display:block; margin-bottom:5px;"><i class="fa-solid fa-boxes-stacked"></i> Composição do Pedido (SKUs):</label>
            <div id="tk-skus-container">${window.renderSKUsTicket()}</div>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <input type="text" id="add-sku-nome" list="lista-produtos-desc" placeholder="SKU ou Produto" style="flex:2; background:#1A1D21; border:1px solid #444; color:white; padding:5px; border-radius:3px; font-size:0.8rem; min-width:120px;">
                <input type="number" id="add-sku-qtd" placeholder="Qtd Un." min="1" style="flex:1; background:#1A1D21; border:1px solid #444; color:white; padding:5px; border-radius:3px; font-size:0.8rem; min-width:60px;">
                <input type="number" id="add-sku-paletes" placeholder="Paletes (Ex: 0.5)" min="0" step="0.1" style="flex:1; background:#1A1D21; border:1px solid #444; color:white; padding:5px; border-radius:3px; font-size:0.8rem; min-width:80px;">
                <button id="btn-add-sku-ticket" class="mark-btn" style="border-color:#39FF14; color:#39FF14; padding:5px;"><i class="fa-solid fa-plus"></i></button>
            </div>
        </div>

        <div style="margin-bottom:15px;">
            <label style="color:#39FF14; font-size:0.8rem; display:block; margin-bottom:5px;">Volumetria Total (Cálculo Automático):</label>
            <div id="tk-volumetria-total" style="background:#0B0E11; border:1px solid #39FF14; color:white; padding:8px; border-radius:4px; width:100%; font-weight:bold; font-size:0.9rem;">
                ${(pedido.volumes || 0).toFixed(2)} Paletes Totais
            </div>
        </div>
    `;

    document.getElementById('tk-modal').innerText = pedido.embalagem || 'VOL';
    document.getElementById('tk-peso').innerText = `${(pedido.pesoKg || 0).toLocaleString('pt-BR')} Kg`;
    document.getElementById('tk-valor').innerText = `R$ ${(pedido.valorMercadoria || 0).toLocaleString('pt-BR')}`;
    
    const btnGeo = document.getElementById('btn-revalidar-geo');
    if (btnGeo) {
        btnGeo.setAttribute('data-action', 'abrirSelecaoItinerarioTicket');
        if (pedido.isMapeadoGeo) {
            btnGeo.style.borderColor = '#39FF14';
            btnGeo.style.color = '#39FF14';
            btnGeo.innerHTML = `<i class="fa-solid fa-check-double"></i> ALTERAR ITINERÁRIO VINCULADO`;
        } else {
            btnGeo.style.borderColor = '#FF3131';
            btnGeo.style.color = '#FF3131';
            btnGeo.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> VINCULAR MAPA E ITINERÁRIO`;
        }
    }

    renderChatHistory(); 
    document.getElementById('tk-justificativa').value = '';
    document.getElementById('modal-ticket').style.display = 'flex';
}

window.addSKUTicket = function() {
    const nome = document.getElementById('add-sku-nome').value.trim();
    const qtd = document.getElementById('add-sku-qtd').value;
    const paletes = document.getElementById('add-sku-paletes').value;
    
    if(!nome || !qtd || !paletes) {
        notify("Preencha Produto, Qtd e Fração de Paletes.", "warning");
        return;
    }
    
    // Converte os paletes com precisão decimal
    ticketAbertoAtual.skusList.push({sku: nome, qtd: parseInt(qtd), paletes: parseFloat(paletes)});
    document.getElementById('tk-skus-container').innerHTML = window.renderSKUsTicket();
    
    document.getElementById('add-sku-nome').value = '';
    document.getElementById('add-sku-qtd').value = '';
    document.getElementById('add-sku-paletes').value = '';
}

window.removerSKUTicket = function(idx) {
    ticketAbertoAtual.skusList.splice(idx, 1);
    document.getElementById('tk-skus-container').innerHTML = window.renderSKUsTicket();
}

// Handlers do Painel de Enriquecimento
window.marcarDataEditadaTicketOut = function() {
    if(ticketAbertoAtual) {
        ticketAbertoAtual.dtSugeridaEntrega = document.getElementById('tk-edit-data-out').value;
        ticketAbertoAtual.dataEditadaManualmente = true;
        notify("Data ajustada. Será preservada em futuras importações.", "info");
    }
};
window.atualizarSKUTicketOut = function(val) {
    if(ticketAbertoAtual) ticketAbertoAtual.sku = val;
};
window.atualizarPaletesTicketOut = function(val) {
    if(ticketAbertoAtual) ticketAbertoAtual.volumes = parseInt(val) || 0;
}

// POP-UP LEAFLET DENTRO DO TICKET
window.abrirSelecaoItinerarioTicket = async function() {
    if(!ticketAbertoAtual) return;
    const itinerariosDB = await StorageManager.getItinerarios();
    const clientesMap = itinerariosDB.filter(i => i.isArmazem === false);
    let opcoes = clientesMap.map(i => `<option value="${i.id_doc || i.rotaId}">${i.nomePonto} (${i.cidadeUF})</option>`).join('');

    let modal = document.getElementById('modal-sel-iti');
    if(modal) window.fecharModalItinerarioOutbound();

    const template = document.getElementById('tpl-modal-sel-iti');
    const clone = template.content.cloneNode(true);

    clone.getElementById('modal-sel-iti-title').innerText = "Atribuir Local de Entrega";
    clone.getElementById('modal-sel-iti-cliente').innerText = ticketAbertoAtual.clienteNome;
    
    const selIti = clone.getElementById('sel-iti-id');
    selIti.innerHTML = `<option value="">-- Selecione o Ponto Logístico --</option>${opcoes}`;
    selIti.addEventListener('change', function(e) { window.previewItinerarioMapa(e.target.value); });

    const btnAplicar = clone.getElementById('btn-aplicar-sel-iti');
    btnAplicar.setAttribute('data-context', 'TICKET');

    const wrapper = clone.getElementById('modal-sel-iti');
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('#btn-cancelar-sel-iti')) {
            window.fecharModalItinerarioOutbound();
        } else if (e.target.closest('#btn-aplicar-sel-iti')) {
            window.vincularItinerarioTicket();
        }
    });

    document.body.appendChild(wrapper);
}

window.vincularItinerarioTicket = async function() {
    const select = document.getElementById('sel-iti-id');
    const itiId = select.value;
    if(!itiId) { if(typeof notify === 'function') notify("Selecione um itinerário da lista.", "error"); return; }

    const itinerariosDB = await StorageManager.getItinerarios();
    const it = itinerariosDB.find(i => (i.id_doc === itiId || i.rotaId === itiId));

    if(it && ticketAbertoAtual) {
        ticketAbertoAtual.itinerarioId = it.id_doc || it.rotaId;
        ticketAbertoAtual.isMapeadoGeo = true;
        ticketAbertoAtual.lat = it.lat || it.latitude;
        ticketAbertoAtual.lng = it.lng || it.longitude;
        ticketAbertoAtual.destinoLocal = it.nomePonto;
        ticketAbertoAtual.entregaCidadeUF = it.cidadeUF;
        
        try {
                await db.collection('pedidos_outbound').doc(ticketAbertoAtual.id_doc).update({
                    itinerarioId: ticketAbertoAtual.itinerarioId,
                    isMapeadoGeo: true,
                    lat: ticketAbertoAtual.lat,
                    lng: ticketAbertoAtual.lng,
                    destinoLocal: ticketAbertoAtual.destinoLocal,
                    entregaCidadeUF: ticketAbertoAtual.entregaCidadeUF
                });
            }
        catch(e) { console.error("Erro ao salvar geo no banco:", e); }
        
        window.fecharModalItinerarioOutbound(); 
        if(typeof notify === 'function') notify(`Itinerário atribuído com sucesso!`, "success");
        
        // Re-renderiza o Ticket para atualizar os crachás imediatamente
        window.abrirTicketOutbound(ticketAbertoAtual.id_doc); 
    }
}

// Variável global para armazenar o ticket atualmente aberto no modal, facilitando o acesso em outras funções como a de ação (recusar/corrigir/validar)
let ticketAbertoAtual = null;
window.abrirTicketInbound = async function(id_doc) {
    const pedido = window.pedidosInboundCache.find(p => p.id_doc === id_doc);
    if(!pedido) return;
    ticketAbertoAtual = pedido;
    
    let contatosInfo = '';
    if (pedido.contatoNome || pedido.contatoTel || pedido.contatoEmail) {
        contatosInfo = `<div style="margin-top:5px; padding-top:5px; border-top:1px dashed #444; font-size:0.75rem; color:#888;">
            <i class="fa-solid fa-address-book"></i> Contato: <span style="color:#ccc;">${pedido.contatoNome || '-'}</span> | 
            <i class="fa-solid fa-phone"></i> Tel: <span style="color:#ccc;">${pedido.contatoTel || '-'}</span> | 
            <i class="fa-solid fa-envelope"></i> E-mail: <span style="color:#ccc;">${pedido.contatoEmail || '-'}</span>
        </div>`;
    }

    document.getElementById('tk-titulo').innerText = `Ticket #${pedido.inboundId} - ${pedido.tipo} (${pedido.status})`;
    document.getElementById('tk-cnpj').innerHTML = `
        <span style="color:white;">${pedido.fornecedorNome} (CNPJ: ${pedido.fornecedorCnpj})</span><br>
        <span style="color:#aaa; font-size:0.8rem;">${pedido.coletaEndereco} - ${pedido.coletaCidadeUF} (CEP: ${pedido.coletaCep})</span>
        ${contatosInfo}
    `;
    document.getElementById('tk-destino').innerHTML = `
        <span style="color:white; font-size:0.9rem;">${pedido.destinoLocal}</span>
    `;

    const kmElement = document.getElementById('tk-km');
    if (kmElement) kmElement.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Calculando OSRM...';
    document.getElementById('modal-ticket').style.display = 'flex';

    let dist = null;
    
    // Tratamento robusto das Coordenadas gravadas
    let latO = pedido.origemLatLng ? (pedido.origemLatLng.lat || pedido.origemLatLng.latitude) : null;
    let lngO = pedido.origemLatLng ? (pedido.origemLatLng.lng || pedido.origemLatLng.longitude || pedido.origemLatLng.lon) : null;
    let latD = pedido.destinoLatLng ? (pedido.destinoLatLng.lat || pedido.destinoLatLng.latitude) : null;
    let lngD = pedido.destinoLatLng ? (pedido.destinoLatLng.lng || pedido.destinoLatLng.longitude || pedido.destinoLatLng.lon) : null;

    const btnGeo = document.getElementById('btn-revalidar-geo');
    if (btnGeo) {
        btnGeo.setAttribute('data-action', 'revalidarGeoTicketAtual');
        if (latO && lngO && latD && lngD) {
            btnGeo.style.borderColor = '#39FF14';
            btnGeo.style.color = '#39FF14';
            btnGeo.innerHTML = `<i class="fa-solid fa-check-double"></i> ROTAS GEOLOCALIZADAS COM SUCESSO`;
        } else {
            btnGeo.style.borderColor = '#FF3131';
            btnGeo.style.color = '#FF3131';
            btnGeo.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> VINCULAR MAPA E ITINERÁRIO`;
        }
    }
    
    if(latO && lngO && latD && lngD) {
        // Envia na sintaxe restrita do OSRM [Lon,Lat]
        let lonLatOrigem = `${lngO},${latO}`;
        let lonLatDestino = `${lngD},${latD}`;
        
        if (typeof window.getRouteDistanceKm === 'function') {
             dist = await window.getRouteDistanceKm([lonLatOrigem, lonLatDestino]);
        }
    }
    
    // Aplicação condicional do Visor
    const kmElementDisplay = document.getElementById('tk-km');
    if (kmElementDisplay) {
        if (dist) {
            kmElementDisplay.innerHTML = `<i class="fa-solid fa-route"></i> Rota Mapeada: ${dist} km`;
        } else {
            kmElementDisplay.innerHTML = '<span style="color:#FF3131;"><i class="fa-solid fa-triangle-exclamation"></i> Falha no trajeto. Sem GPS em uma das pontas. Sincronize abaixo.</span>';
        }
    }

    const modalElement = document.getElementById('tk-modal');
    if (modalElement) modalElement.innerText = pedido.modal;
    const pesoElement = document.getElementById('tk-peso');
    if (pesoElement) {
        let dimensoesStr = pedido.dimensoes ? ` <span style="font-size:0.7rem; color:#aaa;">(${pedido.dimensoes} cm)</span>` : '';
        let pedidoInfo = pedido.referenciaPrincipal || pedido.referenciaDetalhe2 || '-';
        pesoElement.innerHTML = `${pedido.pesoKg} Kg / ${pedido.volumes} Vol(s) / ${pedido.embalagem}${dimensoesStr}<br><span style="font-size:0.7rem; color:#00D4FF;">Ref/Pedido: ${pedidoInfo}</span>`;
    }
    const valorElement = document.getElementById('tk-valor');
    if (valorElement) valorElement.innerText = `R$ ${pedido.valorMercadoria.toFixed(2).replace('.', ',')}`;
    
    // Elementos opcionais que podem não existir
    const urgElement = document.getElementById('tk-urg');
    const urgLiElement = document.getElementById('tk-urg-li');
    if (urgElement && pedido.urgencia) {
        urgElement.innerText = pedido.urgencia;
        if (urgLiElement) urgLiElement.style.display = 'block';
    }
    const solElement = document.getElementById('tk-solicitante');
    const solLiElement = document.getElementById('tk-sol-li');
    if (solElement && pedido.solicitanteNome) {
        solElement.innerText = pedido.solicitanteNome;
        if (solLiElement) solLiElement.style.display = 'block';
    }

    let anexosHtml = '';
    const badges = {
        'po': { icon: 'fa-file-pdf', color: '#FF3131', label: 'PO' },
        'nf': { icon: 'fa-file-invoice', color: '#00D4FF', label: 'NF' },
        'xml': { icon: 'fa-file-code', color: '#39FF14', label: 'XML' },
        'boleto': { icon: 'fa-file-invoice-dollar', color: '#FF8200', label: 'Boleto' },
        'nftransf': { icon: 'fa-file-invoice', color: '#00D4FF', label: 'NF Transf' }
    };

    if (pedido.anexos) {
        for (const [key, filename] of Object.entries(pedido.anexos)) {
            if (filename && filename !== 'Não Anexado' && filename !== 'Mantido Anterior') {
                let b = badges[key] || { icon: 'fa-file', color: '#aaa', label: key };
                anexosHtml += `<button class="mark-btn" style="border-color:${b.color}; color:${b.color}; padding:4px 8px; font-size:0.7rem; display:flex; align-items:center; gap:5px;" onclick="abrirAnexo('${filename}')"><i class="fa-solid ${b.icon}"></i> ${b.label}: ${filename.substring(0,10)}...</button>`;
            }
        }
    }

    if (pedido.tipo === 'COMPRA FOB' && pedido.documentosAnexos && pedido.documentosAnexos.length > 0) {
        pedido.documentosAnexos.forEach((doc, index) => {
            if (doc.arquivo) {
                anexosHtml +=`<button class="mark-btn" style="border-color:#00D4FF; color:#00D4FF; padding:4px 8px; font-size:0.7rem; display:flex; align-items:center; gap:5px;" onclick="abrirAnexo('${doc.arquivo}')"><i class="fa-solid fa-file-invoice"></i> L${index+1} (PO ${doc.po}): ${doc.arquivo.substring(0,10)}...</button>`;
            }
        });
    }

    if(!anexosHtml) anexosHtml = '<span style="color:#666; font-size:0.75rem; font-style:italic;">Nenhum arquivo anexado nesta etapa.</span>';
    const anexosBoxElement = document.getElementById('tk-anexos-box');
    if (anexosBoxElement) anexosBoxElement.innerHTML = anexosHtml;
    const obsElement = document.getElementById('tk-obs');
    if (obsElement) obsElement.innerText = pedido.obs || "Sem observações registradas.";
    if (typeof renderChatHistory === 'function') renderChatHistory();
    const justElement = document.getElementById('tk-justificativa');
    if (justElement) justElement.value = '';
}

window.revalidarGeoTicketAtual = async function() {
    if (!ticketAbertoAtual) return;
    
    const btn = document.getElementById('btn-revalidar-geo');
    const textOrig = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sincronizando...';
    btn.disabled = true;

    try {
        const itinerariosOficiais = await StorageManager.getItinerarios();
        const hubsLogisticos = itinerariosOficiais.filter(i => i.isArmazem === true);
        
        let atualizacoes = {};
        let stringOrigem = ticketAbertoAtual.fornecedorNome || "";
        let stringDestino = ticketAbertoAtual.destinoLocal || "";
        let cnpjFornecedor = ticketAbertoAtual.fornecedorCnpj || "";

        const normalizeStr = (str) => {
            if(!str) return "";
            return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        };
        
        const encontrarPontoSeguro = (stringBusca, cnpj) => {
            if (!stringBusca || stringBusca.trim() === '') return null;
            let sBusca = normalizeStr(stringBusca);
            return itinerariosOficiais.find(iti => {
                if (!iti.nomePonto) return false;
                // Prioriza busca por CNPJ
                if (cnpj && iti.vinculoRaw && iti.vinculoRaw.trim() === cnpj.trim()) return true;
                let nLower = normalizeStr(iti.nomePonto);
                let eLower = iti.entidadeVinculada ? normalizeStr(iti.entidadeVinculada) : "";
                if (nLower === sBusca || sBusca.includes(nLower) || nLower.includes(sBusca)) return true;
                if (eLower && (eLower.includes(sBusca) || sBusca.includes(eLower))) return true;
                return false;
            });
        };

        // Verifica a Origem primeiro
        let origemOficial;
        if (ticketAbertoAtual.tipo === 'TRANSFERÊNCIA') {
            let sBuscaHub = normalizeStr(stringOrigem);
            origemOficial = hubsLogisticos.find(h => {
                let p = normalizeStr(h.nomePonto);
                return sBuscaHub.includes(p) || sBuscaHub.includes('livoltek') || sBuscaHub.includes('eletra');
            });
        } else {
            origemOficial = encontrarPontoSeguro(stringOrigem, cnpjFornecedor);
        }

        if (origemOficial && (origemOficial.lat || origemOficial.latitude) && (origemOficial.lng || origemOficial.longitude)) {
            atualizacoes.origemLatLng = { lat: parseFloat(origemOficial.lat || origemOficial.latitude), lng: parseFloat(origemOficial.lng || origemOficial.longitude) };
            ticketAbertoAtual.origemLatLng = atualizacoes.origemLatLng;
        } else {
            notify(`A Origem '${stringOrigem}' (CNPJ: ${cnpjFornecedor}) não foi encontrada. Redirecionando para cadastro.`, "warning");
            // Redireciona para cadastro com pré-preenchimento
            if (typeof window.redirecionar_para_cadastro_itinerario === 'function') {
                window.redirecionar_para_cadastro_itinerario({
                    nomePonto: stringOrigem,
                    cnpj: cnpjFornecedor,
                    endereco: ticketAbertoAtual.coletaEndereco || "",
                    cep: ticketAbertoAtual.coletaCep || "",
                    cidade: ticketAbertoAtual.coletaCidadeUF ? ticketAbertoAtual.coletaCidadeUF.split('/')[0] : "",
                    uf: ticketAbertoAtual.coletaCidadeUF ? ticketAbertoAtual.coletaCidadeUF.split('/')[1] : "",
                    tipo: "FORNECEDOR"
                });
            }
            if (btn) { btn.innerHTML = textOrig; btn.disabled = false; }
            return; // Interrompe para obrigar o cadastro da origem
        }

        // Verifica o Destino em seguida
        let sBuscaD = normalizeStr(stringDestino);
        let destinoOficial = hubsLogisticos.find(h => {
             let p = normalizeStr(h.nomePonto);
             return sBuscaD.includes(p) || sBuscaD.includes('livoltek') || sBuscaD.includes('eletra');
        });
        
        if (destinoOficial && (destinoOficial.lat || destinoOficial.latitude) && (destinoOficial.lng || destinoOficial.longitude)) {
            atualizacoes.destinoLatLng = { lat: parseFloat(destinoOficial.lat || destinoOficial.latitude), lng: parseFloat(destinoOficial.lng || destinoOficial.longitude) };
            ticketAbertoAtual.destinoLatLng = atualizacoes.destinoLatLng;
        } else {
            let nomeDestinoBkp = stringDestino; // Salva o nome antes de fechar
            fecharTicket();
            notify(`O Destino '${nomeDestinoBkp}' não foi mapeado. Mapeie agora para seguir.`, "warning");
            if (typeof window.abrirCadastroRapidoItinerario === 'function') window.abrirCadastroRapidoItinerario(nomeDestinoBkp);
            if (btn) { btn.innerHTML = textOrig; btn.disabled = false; }
            return;
        }

        // Se passar por ambos, atualiza o ticket e reabre
        if (Object.keys(atualizacoes).length > 0) {
            await StorageManager.updatePedidoInbound(ticketAbertoAtual.id_doc, atualizacoes);
            await window.abrirTicketInbound(ticketAbertoAtual.id_doc);
            notify("Coordenadas atualizadas com sucesso a partir dos Itinerários!", "success");
        }
        
    } catch (e) {
        console.error(e);
        notify("Erro ao sincronizar com Itinerários.", "error");
    } finally {
        if(btn) {
            btn.innerHTML = textOrig;
            btn.disabled = false;
        }
    }
}

function renderChatHistory() {
    let histHtml = '';
    if (ticketAbertoAtual.historico && ticketAbertoAtual.historico.length > 0) {
        histHtml = ticketAbertoAtual.historico.map(h => {
            let isMsg = h.evento.startsWith('MENSAGEM:');
            let colorBar = isMsg ? 'var(--eletra-aqua)' : '#FF8200';
            let icon = isMsg ? 'fa-comment-dots' : 'fa-clock-rotate-left';
            let text = isMsg ? h.evento.replace('MENSAGEM:', '').trim() : h.evento;
            return `
            <div style="border-left: 2px solid ${colorBar}; background: rgba(255,255,255,0.02); padding: 8px 10px; border-radius:0 4px 4px 0;">
                <div style="margin-bottom:3px;">
                    <strong style="color:${colorBar};"><i class="fa-solid ${icon}"></i> ${h.usuario}</strong>
                    <span style="color:#666; font-size:0.65rem; margin-left:5px;">${new Date(h.data).toLocaleString('pt-BR')}</span>
                </div>
                <span style="color:${isMsg ? '#fff' : '#aaa'}; font-size:0.8rem;">${text}</span>
            </div>
            `;
        }).join('');
    } else {
        histHtml = '<span style="color:#555; font-style:italic; padding-left:10px;">Sem interações registradas.</span>';
    }
    const containerHist = document.getElementById('tk-historico');
    containerHist.innerHTML = histHtml;
    // Rola para a mensagem mais recente
    containerHist.scrollTop = containerHist.scrollHeight;
}

window.enviarMensagemTicket = async function() {
    if(!ticketAbertoAtual) return;
    const inputMsg = document.getElementById('tk-nova-msg');
    const msg = inputMsg.value.trim();
    if(!msg) return;
    inputMsg.value = ''; // Limpa o campo
    const novoEvento = {
        data: new Date().toISOString(),
        usuario: CURRENT_USER.name,
        evento: `MENSAGEM: ${msg}`
    };
    try {
        // Atualiza no banco de dados (Firebase)
        await db.collection('pedidos_inbound').doc(ticketAbertoAtual.id_doc).update({
            historico: firebase.firestore.FieldValue.arrayUnion(novoEvento)
        });

        // Atualiza a interface visualmente
        if(!ticketAbertoAtual.historico) ticketAbertoAtual.historico = [];
        ticketAbertoAtual.historico.push(novoEvento);
        renderChatHistory();

        // Envia notificação pro dono do ticket (Se não for ele próprio escrevendo)
        const isSolicitante = CURRENT_USER.id === ticketAbertoAtual.solicitanteId;
        if(!isSolicitante) {
            window.dispatchSmartNotification(`Nova mensagem no ticket ${ticketAbertoAtual.inboundId}: ${msg.substring(0,30)}...`, 'STATUS', 'INBOUND', ticketAbertoAtual.solicitanteId);
        }
        notify("Mensagem enviada com sucesso!", "success");
    } catch (e) {
        console.error("Erro ao enviar mensagem:", e);
        notify("Erro ao enviar mensagem no chamado.", "error");
    }
}

window.fecharTicket = function() {
    document.getElementById('modal-ticket').style.display = 'none';
    ticketAbertoAtual = null;
}

// Função para redirecionar e pré-preencher o cadastro de itinerário
window.redirecionar_para_cadastro_itinerario = function(dadosPonto) {
    // Armazena os dados na sessionStorage para recuperar após o redirect
    sessionStorage.setItem('formulario_itinerario_prefill', JSON.stringify({
        nomePonto: dadosPonto.nomePonto || '',
        cnpj: dadosPonto.cnpj || '',
        endereco: dadosPonto.endereco || '',
        cep: dadosPonto.cep || '',
        cidade: dadosPonto.cidade || '',
        uf: dadosPonto.uf || '',
        tipo: dadosPonto.tipo || 'FORNECEDOR',
        timestamp: new Date().toISOString()
    }));
    
    // Redireciona para a página de cadastros
    if (typeof loadPage === 'function') {
        loadPage('Cadastro de Itinerários', 'CADASTROS');
    } else if (typeof navigateTo === 'function') {
        navigateTo('cadastros');
    } else {
        // Fallback: redireciona via URL
        window.location.href = '?page=CADASTROS&tab=itinerarios';
    }
}

window.acionarTicket = async function(novoStatus, btnElement = null) {
    if(!ticketAbertoAtual) return;
    const justificativa = document.getElementById('tk-justificativa').value.trim();
    
    if ((novoStatus === 'RECUSADO' || novoStatus === 'AGUARDANDO CORREÇÃO') && justificativa === '') {
        notify("A justificativa é obrigatória para devolver ou recusar a carga.", "error");
        return;
    }
    
    let textoOriginal = "";
    if (btnElement) {
        textoOriginal = btnElement.innerHTML;
        btnElement.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> PROCESSANDO...';
        btnElement.disabled = true;
    }
    
    let atualizacoesExtra = {};
    const isOutbound = ticketAbertoAtual.fluxo === 'OUTBOUND';
    
    if (novoStatus === 'VALIDADO (PRONTO P/ ROTEIRIZAR)') {
        
        // --- HARD LOCK OUTBOUND ---
        if (isOutbound) {
            let bloqueios = [];
            
            if (!ticketAbertoAtual.notasFiscais || ticketAbertoAtual.notasFiscais.trim() === '') {
                bloqueios.push("Nota Fiscal (Aguardando Faturamento)");
            }
            if (!ticketAbertoAtual.volumes || ticketAbertoAtual.volumes <= 0) {
                bloqueios.push("Volumetria de Paletes em branco");
            }
            if (!ticketAbertoAtual.isMapeadoGeo) {
                bloqueios.push("Malha Logística (Itinerário não vinculado)");
            }
            
            if (bloqueios.length > 0) {
                notify("BLOQUEIO DE COMPLIANCE! Pendências: " + bloqueios.join(" | "), "error");
                return; // Aborta a Validação
            }

            atualizacoesExtra = {
                sku: ticketAbertoAtual.sku || [],
                volumes: ticketAbertoAtual.volumes,
                dtSugeridaEntrega: ticketAbertoAtual.dtSugeridaEntrega,
                dataEditadaManualmente: ticketAbertoAtual.dataEditadaManualmente || false,
                isMapeadoGeo: ticketAbertoAtual.isMapeadoGeo,
                itinerarioId: ticketAbertoAtual.itinerarioId,
                lat: ticketAbertoAtual.lat,
                lng: ticketAbertoAtual.lng,
                destinoLocal: ticketAbertoAtual.destinoLocal,
                entregaCidadeUF: ticketAbertoAtual.entregaCidadeUF
            };
        } 
        // --- VALIDAÇÃO INBOUND (Original Intocada) ---
        else {
            if (btnElement) {
                btnElement.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AUDITANDO MALHA...';
            }

            const itinerariosOficiais = await StorageManager.getItinerarios();
            const hubsLogisticos = itinerariosOficiais.filter(i => i.isArmazem === true);
            
            const normalizeStr = (str) => {
                if(!str) return "";
                return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
            };
            
            let stringDestino = ticketAbertoAtual.destinoLocal || "";
            let sBuscaD = normalizeStr(stringDestino);
            
            let hubDestino = hubsLogisticos.find(h => {
                 let p = normalizeStr(h.nomePonto);
                 return sBuscaD.includes(p) || sBuscaD.includes('livoltek') || sBuscaD.includes('eletra');
            });

            if (!hubDestino || !(hubDestino.lat || hubDestino.latitude)) {
                if (btnElement) { btnElement.innerHTML = textoOriginal; btnElement.disabled = false; }
                fecharTicket();
                notify(`Destino '${stringDestino}' sem GPS. Mapeie agora.`, "warning");
                if (typeof window.abrirCadastroRapidoItinerario === 'function') window.abrirCadastroRapidoItinerario(stringDestino);
                return;
            }
            
            atualizacoesExtra.destinoLatLng = { lat: parseFloat(hubDestino.lat || hubDestino.latitude), lng: parseFloat(hubDestino.lng || hubDestino.longitude) };

            let latO = ticketAbertoAtual.origemLatLng ? (ticketAbertoAtual.origemLatLng.lat || ticketAbertoAtual.origemLatLng.latitude) : null;
            let lngO = ticketAbertoAtual.origemLatLng ? (ticketAbertoAtual.origemLatLng.lng || ticketAbertoAtual.origemLatLng.longitude || ticketAbertoAtual.origemLatLng.lon) : null;
            
            if (!latO || !lngO) {
                let stringOrigem = ticketAbertoAtual.fornecedorNome || "";
                let sBuscaO = normalizeStr(stringOrigem);
                let cnpjFornecedor = ticketAbertoAtual.fornecedorCnpj || "";
                
                let origemOficial = itinerariosOficiais.find(iti => {
                    if (!iti.nomePonto) return false;
                    // Prioriza busca por CNPJ
                    if (cnpjFornecedor && iti.vinculoRaw && iti.vinculoRaw.trim() === cnpjFornecedor.trim()) return true;
                    let nLower = normalizeStr(iti.nomePonto);
                    let eLower = iti.entidadeVinculada ? normalizeStr(iti.entidadeVinculada) : "";
                    return (nLower === sBuscaO || sBuscaO.includes(nLower) || nLower.includes(sBuscaO) || (eLower && (eLower.includes(sBuscaO) || sBuscaO.includes(eLower))));
                });

                if (origemOficial && (origemOficial.lat || origemOficial.latitude) && (origemOficial.lng || origemOficial.longitude)) {
                     latO = parseFloat(origemOficial.lat || origemOficial.latitude);
                     lngO = parseFloat(origemOficial.lng || origemOficial.longitude);
                } else {
                     if (btnElement) { btnElement.innerHTML = textoOriginal; btnElement.disabled = false; }
                     fecharTicket();
                     notify(`FALHA GEO: A Origem '${stringOrigem}' (CNPJ: ${cnpjFornecedor}) não está mapeada. Redirecionando para cadastro.`, "warning");
                     // Redireciona para cadastro com pré-preenchimento
                     if (typeof window.redirecionar_para_cadastro_itinerario === 'function') {
                         window.redirecionar_para_cadastro_itinerario({
                             nomePonto: stringOrigem,
                             cnpj: cnpjFornecedor,
                             endereco: ticketAbertoAtual.coletaEndereco || "",
                             cep: ticketAbertoAtual.coletaCep || "",
                             cidade: ticketAbertoAtual.coletaCidadeUF ? ticketAbertoAtual.coletaCidadeUF.split('/')[0] : "",
                             uf: ticketAbertoAtual.coletaCidadeUF ? ticketAbertoAtual.coletaCidadeUF.split('/')[1] : "",
                             tipo: "FORNECEDOR"
                         });
                     }
                     return;
                }
            }
            
            atualizacoesExtra.origemLatLng = { lat: parseFloat(latO), lng: parseFloat(lngO) };
            if (btnElement) { btnElement.innerHTML = textoOriginal; btnElement.disabled = false; }
        }
    }
    
    if(!confirm(`Confirma a alteração deste ticket para: ${novoStatus}?`)) {
        if (btnElement) { btnElement.innerHTML = textoOriginal; btnElement.disabled = false; }
        return;
    }
    
    if (btnElement) {
        btnElement.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> SALVANDO...';
        btnElement.disabled = true;
    }
    
    const updates = {
        status: novoStatus,
        logisticaObs: justificativa,
        analistaId: CURRENT_USER.id,
        analistaNome: CURRENT_USER.name,
        dataAnalise: new Date().toISOString(),
        ...atualizacoesExtra, 
        historico: firebase.firestore.FieldValue.arrayUnion({
            data: new Date().toISOString(),
            usuario: CURRENT_USER.name,
            evento: `Status atualizado para: ${novoStatus}.${justificativa ? ' Justificativa: ' + justificativa : ''}`
        })
    };
    
    try {
        let isSuccess = true;
        
        // Grava na coleção correta (Inbound ou Outbound)
        if (isOutbound) {
            await db.collection('pedidos_outbound').doc(ticketAbertoAtual.id_doc).update(updates);
        } else {
            // Reincorpora a proteção "res.success" do código antigo
            const res = await StorageManager.updatePedidoInbound(ticketAbertoAtual.id_doc, updates);
            if (!res.success) isSuccess = false;
        }

        if (isSuccess) {
            fecharTicket();
            notify(`Ticket ${novoStatus}!`, "success");
            
            // Dispara notificação se for Inbound (Outbound não tem solicitante interno GLPI)
            if (!isOutbound) {
                let msgNotificacao = `A sua solicitação (${ticketAbertoAtual.referenciaPrincipal}) foi atualizada para: ${novoStatus}.`;
                if(justificativa) msgNotificacao += ` Motivo: ${justificativa}`;
                window.dispatchSmartNotification(msgNotificacao, 'STATUS', 'INBOUND', ticketAbertoAtual.solicitanteId);
            }
            
            window.renderConsolidacaoCarga(document.getElementById('workspace'));
        } else {
            notify("Falha interna ao gravar o ticket de Inbound.", "error");
        }
    } catch(e) {
        console.error("Erro ao validar ticket:", e);
        notify("Falha crítica ao gravar alteração de status no sistema.", "error");
        if (btnElement) { btnElement.innerHTML = textoOriginal; btnElement.disabled = false; }
    }
}

window.abrirAnexo = function(urlOrName) {
    if(urlOrName.startsWith('http')) {
        window.open(urlOrName, '_blank');
    } else {
        const win = window.open('', '_blank');
        win.document.write(`
            <html>
                <head><title>Visualizador de Anexos</title></head>
                <body style="background:#1A1D21; color:#fff; font-family:sans-serif; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; margin:0;">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style="width:80px; fill:var(--eletra-aqua, #00D4FF); margin-bottom:20px;">
                        <path d="M0 64C0 28.7 28.7 0 64 0H229.5c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3V448c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V64zm384 192c0-17.7-14.3-32-32-32H160c-17.7 0-32 14.3-32 32s14.3 32 32 32h192c17.7 0 32-14.3 32-32zm0 96c0-17.7-14.3-32-32-32H160c-17.7 0-32 14.3-32 32s14.3 32 32 32h192c17.7 0 32-14.3 32-32z"/>
                    </svg>
                    <h2>Visualização do Documento</h2>
                    <p style="color:#aaa;">Arquivo: <strong>${urlOrName}</strong></p>
                    <p style="max-width:500px; text-align:center; margin-top:20px; font-size:0.9rem; color:#888;">Neste ambiente de demonstração, o arquivo físico não foi armazenado na cloud para poupar custos. Em produção, você veria o PDF ou XML diretamente nesta janela via Firebase Storage.</p>
                </body>
            </html>
        `);
        win.document.close();
    }
}

window.toggleAllConsolidacao = function(masterCheckbox) {
    const checkboxes = document.querySelectorAll('.chk-consolidar');
    checkboxes.forEach(chk => chk.checked = masterCheckbox.checked);
}

window.enviarParaRoteirizador = function() {
    const selecionados = Array.from(document.querySelectorAll('.chk-consolidar:checked'));
    if (selecionados.length === 0) {
        notify("Selecione pelo menos um pedido para consolidar.", "error");
        return;
    }
    // Extrai os objetos JSON embutidos nos checkboxes
    const cargasParaRoteirizar = selecionados.map(chk => JSON.parse(chk.getAttribute('data-json')));
    // Guarda na memória global do navegador para a tela do Roteirizador conseguir ler
    window.cargasConsolidadasPendentes = cargasParaRoteirizar;
    notify(`${cargasParaRoteirizar.length} carga(s) consolidada(s). Transferindo para o Roteirizador...`, "success");
    
    const btnEnviarRot = document.getElementById('btn-enviar-roteirizador');
    if (btnEnviarRot) {
        btnEnviarRot.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ENVIANDO PARA ROTEIRIZAÇÃO...';
        btnEnviarRot.disabled = true;
    }

    // Faz a transição de tela automática
    setTimeout(() => {
        loadPage('Roteirizador', 'PLANEJAMENTO');
    }, 800);
}

// ÉPICO 1: MOTOR ETL OUTBOUND E CONSOLIDAÇÃO DE DADOS
window.STAGING_OUTBOUND_STATE = { 
    data: [], 
    sortField: null, 
    sortAsc: true, 
    filters: {
        outboundId: '',
        clienteNome: '',
        notasFiscais: '',
        dtSugeridaEntrega: '',
        volumesERP: ''
    }
}

window.acionarImportacaoOutbound = function() {
    let fileInput = document.getElementById('import-outbound-input');
    if (!fileInput) {
        fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'import-outbound-input';
        fileInput.style.display = 'none';
        fileInput.accept = '.csv, .xlsx, .xls, .html';
        fileInput.onchange = window.processarArquivoProtheusOutbound;
        document.body.appendChild(fileInput);
    }
    fileInput.click();
}

window.processarArquivoProtheusOutbound = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (typeof notify === 'function') notify("Lendo binários da matriz do Protheus. Aguarde...", "info");

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
            
            if(rawJson.length === 0) throw new Error("Matriz vazia.");
            window.agruparEValidarPedidosOutbound(rawJson);
        } catch (error) {
            console.error("Erro ETL:", error);
            if (typeof notify === 'function') notify("Falha ao estruturar a matriz.", "error");
        } finally {
            event.target.value = ""; 
        }
    };
    reader.readAsArrayBuffer(file);
}

window.agruparEValidarPedidosOutbound = async function(rawData) {
    const mapPedidos = {};
    const existentesSnap = await db.collection('pedidos_outbound').get();
    const existentes = {};
    existentesSnap.forEach(d => { existentes[d.id] = d.data(); });

    rawData.forEach(row => {
        const numeroPed = String(row["Numero"] || "").trim();
        if(!numeroPed) return; 
        
        const pesoBruto = parseFloat(String(row["Peso Bruto"] || "0").replace(/\./g, '').replace(',', '.')) || 0;
        const totalPed = parseFloat(String(row["Total do Ped"] || "0").replace(/\./g, '').replace(',', '.')) || 0;
        const volumeErp = parseFloat(String(row["Volume 1"] || "0").replace(/\./g, '').replace(',', '.')) || 0;
        const nf = String(row["Nota Fiscal"] || "").trim();
        const cnpjCliente = String(row["CNPJ/CPF"] || "").replace(/\D/g, '');
        const nomeCliente = String(row["Nome Cli/For"] || "").trim();
        let dataSugerida = String(row["Dt. Sug. Ent"] || "").trim(); 
        let dtFinalISO = "";

        if(dataSugerida.includes('/')) {
            let pts = dataSugerida.split('/');
            if(pts.length === 3) {
                dtFinalISO = `${pts[2]}-${pts[1].padStart(2, '0')}-${pts[0].padStart(2, '0')}`;
            }
        } else {
            dtFinalISO = dataSugerida; 
        }

        // MÁGICA 1: Procura se o pedido já existe no Firebase pelo número do ERP, não pelo ID.
        let orderExistente = Object.values(existentes).find(e => e.outboundId === numeroPed);
        
        // Se já existe, usa o ID antigo. Se não, usa um temporário para o Bucket.
        const id_doc_final = orderExistente ? orderExistente.id_doc : `TEMP-${numeroPed}`;

        if (!mapPedidos[numeroPed]) {
            let dtFinal = dtFinalISO;
            let editada = false;
            let statusExistente = 'AGUARDANDO VALIDAÇÃO';

            if(orderExistente) {
                if(orderExistente.dataEditadaManualmente) {
                    dtFinal = orderExistente.dtSugeridaEntrega;
                    editada = true;
                }
                statusExistente = orderExistente.status || 'AGUARDANDO VALIDAÇÃO';
            }

            const logInicial = {
                data: new Date().toISOString(),
                usuario: window.CURRENT_USER ? window.CURRENT_USER.name : 'Motor ETL',
                evento: 'Pedido importado e adicionado à Consolidação de Cargas.'
            };

            mapPedidos[numeroPed] = {
                id_doc: id_doc_final,
                outboundId: numeroPed,
                tipo: 'SAÍDA (VENDA)',
                clienteNome: nomeCliente,
                clienteCNPJ: cnpjCliente,
                destinoLocal: String(row["End.Entrega"] || ""),
                entregaCidadeUF: `${row["Mun.Prest."] || ""} / ${row["UF. Prest."] || ""}`,
                pesoKg: 0,
                valorMercadoria: 0,
                volumesERP: 0,
                embalagem: String(row["Especie 1"] || "VOL").trim(),
                notasFiscaisSet: new Set(),
                status: statusExistente, 
                fluxo: 'OUTBOUND',
                dtSugeridaEntrega: dtFinal,
                isMapeadoGeo: orderExistente ? orderExistente.isMapeadoGeo : false,
                cadastradoPor: window.CURRENT_USER ? window.CURRENT_USER.name : 'Motor ETL',
                timestamp: new Date().toISOString(),
                historico: orderExistente ? orderExistente.historico : [logInicial],
                _jaExistia: !!orderExistente 
            };
        }

        mapPedidos[numeroPed].pesoKg += pesoBruto;
        mapPedidos[numeroPed].valorMercadoria += totalPed;
        mapPedidos[numeroPed].volumesERP += volumeErp;
        if (nf && nf !== "0") mapPedidos[numeroPed].notasFiscaisSet.add(nf);
    });

    const loteParaStaging = Object.values(mapPedidos).map(p => {
        const nfNova = Array.from(p.notasFiscaisSet).join(", ");
        const nfAntiga = existentes[p.id_doc] ? (existentes[p.id_doc].notasFiscais || '') : '';
        p.notasFiscais = nfNova;
        p._faturadoAgora = false;
        if (p._jaExistia && !nfAntiga && nfNova) p._faturadoAgora = true;
        delete p.notasFiscaisSet;
        return p;
    });

    if (typeof window.renderStagingAreaOutbound === 'function') window.renderStagingAreaOutbound(loteParaStaging);
}

window.renderStagingAreaOutbound = function(lote) {
    const workspace = document.getElementById('workspace');
    if(!workspace) return;
    
    lote.forEach((item, idx) => item._tmpId = idx);
    window.STAGING_OUTBOUND_STATE.data = lote;

        const template = document.getElementById('tpl-staging-outbound');
        if (!template) {
            workspace.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-staging-outbound não encontrado.</div>';
            return;
        }

        workspace.innerHTML = '';
        const clone = template.content.cloneNode(true);

        const container = clone.getElementById('staging-outbound-container');
        if (container) {
            container.addEventListener('click', function(e) {
                if (e.target.closest('#btn-discard-staging')) {
                    renderCargaPedidos(document.getElementById('workspace'));
                } else if (e.target.closest('#btn-consolidar-staging')) {
                    window.efetivarConsolidacaoOutbound();
                } else if (e.target.closest('#chk-all-staging')) {
                    window.toggleAllStaging(e.target.closest('#chk-all-staging'));
                } else if (e.target.closest('.th-sort-stg')) {
                    window.ordenarStagingOutbound(e.target.closest('.th-sort-stg').getAttribute('data-col'));
                }
            });

            container.addEventListener('input', function(e) {
                if (e.target.classList.contains('stg-filter-input')) {
                    window.filtrarColunaStaging(e.target.getAttribute('data-col'), e.target.value);
                } else if (e.target.classList.contains('stg-date-input')) {
                    window.registrarEdicaoDataOutbound(e.target.getAttribute('data-id'), e.target.value);
                }
            });
        }

        workspace.appendChild(clone);
    window.renderStagingTbody();
}

window.renderStagingTbody = function() {
    const tbody = document.getElementById('tbody-staging-outbound');
    if(!tbody) return;

    let lista = window.STAGING_OUTBOUND_STATE.data;

    // 1. Aplicação dos Filtros por Coluna
    const filters = window.STAGING_OUTBOUND_STATE.filters;
    lista = lista.filter(p => {
        return Object.keys(filters).every(key => {
            if (!filters[key]) return true;
            const val = String(p[key] || '').toLowerCase();
            return val.includes(filters[key].toLowerCase());
        });
    });

    // 2. Aplicação da Ordenação
    const sf = window.STAGING_OUTBOUND_STATE.sortField;
    const asc = window.STAGING_OUTBOUND_STATE.sortAsc ? 1 : -1;
    if (sf) {
        lista.sort((a, b) => {
            let valA = a[sf]; let valB = b[sf];
            if (typeof valA === 'string') valA = valA.toLowerCase();
            if (typeof valB === 'string') valB = valB.toLowerCase();
            return (valA < valB ? -1 : valA > valB ? 1 : 0) * asc;
        });
    }

    let html = '';
    lista.forEach(p => {
        const nfStatusHtml = p.notasFiscais 
            ? `<span style="color:#00D4FF; font-weight:bold; font-size:0.75rem;">${p.notasFiscais}</span>` 
            : `<span style="color:#FF8200; font-weight:bold; font-size:0.75rem;">AGUARDANDO FATURAMENTO</span>`;
            
        html += `
            <tr id="stg-out-row-${p._tmpId}" style="border-bottom:1px solid #222;" class="row-hover">
                <td style="text-align:center;"><input type="checkbox" class="chk-staging" value="${p._tmpId}" style="transform: scale(1.2); cursor:pointer;" checked></td>
                <td style="color:var(--eletra-orange); font-weight:bold;">${p.outboundId}</td>
                <td><strong style="color:#fff; font-size:0.8rem;">${p.clienteNome}</strong></td>
                <td>${nfStatusHtml}</td>
                <td><input type="date" class="stg-date-input" data-id="${p._tmpId}" value="${p.dtSugeridaEntrega}" style="background:#0B0E11; border:1px solid #444; color:white; padding:5px; border-radius:3px; font-size:0.8rem;"></td>
                <td><span style="color:#aaa; font-size:0.8rem;">${p.volumesERP} ${p.embalagem} | ${p.pesoKg.toLocaleString('pt-BR', {minimumFractionDigits: 2})} Kg</span></td>
            </tr>
        `;
    });
    
    tbody.innerHTML = html || '<tr><td colspan="6" style="text-align:center; padding:20px; color:#888;">Nenhum pedido compatível com os filtros.</td></tr>';
}

window.filtrarColunaStaging = function(campo, valor) {
    window.STAGING_OUTBOUND_STATE.filters[campo] = valor;
    window.renderStagingTbody();
}

window.toggleAllStaging = function(master) { document.querySelectorAll('.chk-staging').forEach(chk => chk.checked = master.checked); }

window.STAGING_ITINERARIO_IDS = [];

window.abrirSelecaoItinerarioOutbound = async function(tmpIdClicked) {
    const checkeds = document.querySelectorAll('.chk-staging:checked');
    let idsToProcess = [];
    
    if (checkeds.length > 0) {
        idsToProcess = Array.from(checkeds).map(c => c.value);
        if (!idsToProcess.includes(String(tmpIdClicked))) {
            idsToProcess = [String(tmpIdClicked)];
        }
    } else {
        idsToProcess = [String(tmpIdClicked)];
    }

    let firstClient = null;
    let itemsToProcess = [];

    for (let id of idsToProcess) {
        let item = window.STAGING_OUTBOUND_STATE.data.find(x => String(x._tmpId) === String(id));
        if(item) {
            let normalizeCli = item.clienteNome ? item.clienteNome.toLowerCase().trim() : '';
            if(firstClient === null) {
                firstClient = normalizeCli;
            } else if (firstClient !== normalizeCli) {
                if(typeof notify === 'function') notify("BLOQUEADO: Os pedidos marcados pertencem a clientes diferentes. Selecione apenas pedidos do mesmo cliente para aplicar o Itinerário em Lote.", "error");
                return;
            }
            itemsToProcess.push(item);
        }
    }

    if(itemsToProcess.length === 0) return;
    
    window.STAGING_ITINERARIO_IDS = idsToProcess;

    const itinerariosDB = await StorageManager.getItinerarios();
    const clientesMap = itinerariosDB.filter(i => i.isArmazem === false);
    let opcoes = clientesMap.map(i => `<option value="${i.id_doc || i.rotaId}">${i.nomePonto} (${i.cidadeUF})</option>`).join('');

    let modal = document.getElementById('modal-sel-iti');
    if(modal) window.fecharModalItinerarioOutbound();

    const tituloCli = itemsToProcess[0].clienteNome;
    const msgMultiplo = itemsToProcess.length > 1 ? `<br><span style="color:#00D4FF; font-size:0.8rem; margin-top:5px; display:block;">O itinerário selecionado será aplicado em <strong>${itemsToProcess.length}</strong> pedidos simultaneamente.</span>` : '';

    const template = document.getElementById('tpl-modal-sel-iti');
    const clone = template.content.cloneNode(true);

    clone.getElementById('modal-sel-iti-title').innerText = "Atribuir Local de Entrega Oficial";
    clone.getElementById('modal-sel-iti-cliente').innerText = tituloCli;
    clone.getElementById('modal-sel-iti-multiplo').innerHTML = msgMultiplo;
    
    const selIti = clone.getElementById('sel-iti-id');
    selIti.innerHTML = `<option value="">-- Selecione o Ponto Logístico --</option>${opcoes}`;
    selIti.addEventListener('change', function(e) { window.previewItinerarioMapa(e.target.value); });

    const btnAplicar = clone.getElementById('btn-aplicar-sel-iti');
    btnAplicar.setAttribute('data-context', 'OUTBOUND');

    const wrapper = clone.getElementById('modal-sel-iti');
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('#btn-cancelar-sel-iti')) {
            window.fecharModalItinerarioOutbound();
        } else if (e.target.closest('#btn-aplicar-sel-iti')) {
            window.vincularItinerarioOutbound();
        }
    });

    document.body.appendChild(wrapper);
}

window.vincularItinerarioOutbound = async function() {
    const select = document.getElementById('sel-iti-id');
    const itiId = select.value;
    if(!itiId) { if(typeof notify === 'function') notify("Selecione um itinerário da lista para prosseguir.", "error"); return; }

    const itinerariosDB = await StorageManager.getItinerarios();
    const it = itinerariosDB.find(i => (i.id_doc === itiId || i.rotaId === itiId));

    if(it) {
        let aplicados = 0;
        for (let tmpId of window.STAGING_ITINERARIO_IDS) {
            const item = window.STAGING_OUTBOUND_STATE.data.find(x => String(x._tmpId) === String(tmpId));
            if(item) {
                item.itinerarioId = it.id_doc || it.rotaId;
                item.isMapeadoGeo = true;
                item.lat = it.lat || it.latitude;
                item.lng = it.lng || it.longitude;
                item.destinoLocal = it.nomePonto;
                item.entregaCidadeUF = it.cidadeUF;
                aplicados++;
            }
        }
        window.fecharModalItinerarioOutbound(); // Desmonta mapa e popup
        if(typeof notify === 'function') notify(`Itinerário atribuído com sucesso a ${aplicados} pedido(s)!`, "success");
        
        window.STAGING_ITINERARIO_IDS = []; 
        window.renderStagingTbody(); 
    }
}

// Motores de Memória (UI)
window.toggleAllStaging = function(m) { document.querySelectorAll('.chk-staging').forEach(c => c.checked = m.checked); };
window.ordenarStagingOutbound = function(campo) {
    if(window.STAGING_OUTBOUND_STATE.sortField === campo) {
        window.STAGING_OUTBOUND_STATE.sortAsc = !window.STAGING_OUTBOUND_STATE.sortAsc;
    } else {
        window.STAGING_OUTBOUND_STATE.sortField = campo;
        window.STAGING_OUTBOUND_STATE.sortAsc = true;
    }
    window.renderStagingTbody();
}
window.filtrarStagingOutbound = function(t) { window.STAGING_OUTBOUND_STATE.filterText = t; window.renderStagingTbody(); };
window.registrarEdicaoDataOutbound = function(id, v) { let i = window.STAGING_OUTBOUND_STATE.data.find(x => String(x._tmpId) === String(id)); if(i) { i.dtSugeridaEntrega = v; i.dataEditadaManualmente = true; } };
window.atualizarVolumetriaStaging = function(id, v) { let i = window.STAGING_OUTBOUND_STATE.data.find(x => String(x._tmpId) === String(id)); if(i) i.volumes = parseInt(v) || 0; };

window.efetivarConsolidacaoOutbound = async function() {
    const checkeds = document.querySelectorAll('.chk-staging:checked');
    if(checkeds.length === 0) {
        if(typeof notify === 'function') notify("Selecione pelo menos um pedido para enviar à Consolidação.", "error");
        return;
    }

    const idsSelecionados = Array.from(checkeds).map(c => c.value);
    const loteFinal = [];

    for (const tmpId of idsSelecionados) {
        const p = window.STAGING_OUTBOUND_STATE.data.find(x => String(x._tmpId) === String(tmpId));
        if (!p) continue; 
        
        p.status = 'AGUARDANDO VALIDAÇÃO'; 
        
        if (p._faturadoAgora) {
            const logFaturamento = {
                data: new Date().toISOString(),
                usuario: 'Sistema ERP',
                evento: `Faturamento do pedido registrado via Protheus (NF: ${p.notasFiscais}).`
            };
            p.historico.push(logFaturamento);
            p._novoLog = logFaturamento;
        } else {
            p._novoLog = null; 
        }

        loteFinal.push(p);
    }

    if(!confirm(`Confirma o envio de ${loteFinal.length} pedido(s) para a base de Consolidação de Cargas?`)) return;

    if(typeof notify === 'function') notify("Incorporando pedidos ao sistema...", "info");

    try {
        let batch = db.batch();
        let batchCount = 0;
        const colecaoOutbound = db.collection('pedidos_outbound');

        // MÁGICA 2: GERA O PREFIXO yymmdd E BUSCA A SEQUÊNCIA NO BANCO
        const hojeETL = new Date();
        const yy = String(hojeETL.getFullYear()).slice(-2);
        const mm = String(hojeETL.getMonth() + 1).padStart(2, '0');
        const dd = String(hojeETL.getDate()).padStart(2, '0');
        const prefixoID = `${yy}${mm}${dd}`;

        const snapshot = await colecaoOutbound
            .where('id_doc', '>=', prefixoID + '000')
            .where('id_doc', '<=', prefixoID + '999')
            .get();
        
        let maxSeq = 0;
        snapshot.docs.forEach(doc => {
            const seq = parseInt(doc.id.slice(-3));
            if(seq > maxSeq) maxSeq = seq;
        });
        
        let currentSeq = maxSeq + 1; // Próximo número disponível

        for (const pedido of loteFinal) {
            // Se o pedido não existia no banco, ele ganha o ID Sequencial (yymmddxxx)
            if (!pedido._jaExistia) {
                pedido.id_doc = `${prefixoID}${String(currentSeq++).padStart(3, '0')}`;
            }

            const docRef = colecaoOutbound.doc(pedido.id_doc);
            const logRealNovo = pedido._novoLog; 
            
            // Limpa as variáveis temporárias antes de gravar no banco
            delete pedido.historico; 
            delete pedido._tmpId; 
            delete pedido._novoLog; 
            delete pedido._jaExistia;
            delete pedido._faturadoAgora;

            batch.set(docRef, pedido, { merge: true }); 
            
            if (logRealNovo) {
                 batch.update(docRef, { historico: firebase.firestore.FieldValue.arrayUnion(logRealNovo) });
            }
            
            batchCount++;
            if (batchCount === 240) { await batch.commit(); batch = db.batch(); batchCount = 0; }
        }

        if (batchCount > 0) await batch.commit();

        if(typeof notify === 'function') notify(`Pedidos transferidos para Consolidação com sucesso!`, "success");
        window.STAGING_OUTBOUND_STATE.data = null; 
        
        if(typeof loadPage === 'function') loadPage('Consolidação de Carga', 'PLANEJAMENTO');
    } catch (e) {
        console.error("Erro na consolidação:", e);
        if(typeof notify === 'function') notify("Erro crítico ao gravar.", "error");
    }
}

window.previewMapaInstancia = null;
window.previewMapaMarker = null;

window.fecharModalItinerarioOutbound = function() {
    if(window.previewMapaInstancia) {
        window.previewMapaInstancia.remove(); // Desmonta o mapa da memória para não bugar na próxima abertura
        window.previewMapaInstancia = null;
        window.previewMapaMarker = null;
    }
    const modal = document.getElementById('modal-sel-iti');
    if(modal) modal.remove();
}

window.previewItinerarioMapa = async function(itiId) {
    const mapDiv = document.getElementById('mapa-preview-iti');
    if(!itiId) {
        mapDiv.style.display = 'none';
        return;
    }

    const itinerariosDB = await StorageManager.getItinerarios();
    const it = itinerariosDB.find(i => (i.id_doc === itiId || i.rotaId === itiId));

    if(it && (it.lat || it.latitude) && (it.lng || it.longitude)) {
        let lat = parseFloat(it.lat || it.latitude);
        let lng = parseFloat(it.lng || it.longitude);

        mapDiv.style.display = 'block';

        if(!window.previewMapaInstancia) {
            window.previewMapaInstancia = L.map('mapa-preview-iti').setView([lat, lng], 15);
            L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png').addTo(window.previewMapaInstancia);
            window.previewMapaMarker = L.marker([lat, lng]).addTo(window.previewMapaInstancia);
        } else {
            window.previewMapaInstancia.setView([lat, lng], 15);
            window.previewMapaMarker.setLatLng([lat, lng]);
        }
        
        // Timeout pequeno necessário para o Leaflet renderizar tiles corretamente dentro de Popups CSS
        setTimeout(() => window.previewMapaInstancia.invalidateSize(), 200);
    } else {
        mapDiv.style.display = 'none';
    }
}

/*BOTÃO ROTEIRIZADOR*/
let mapaRoteiro = null;
let mapaMarkers = null;
window.cacheValidados = []; 
window.roteirizadorModo = 'INBOUND';
window.renderRoteirizador = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Roteirizador Inteligente...</div>';
    
    const template = document.getElementById('tpl-roteirizador');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-roteirizador não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const mainContainer = clone.getElementById('roteirizador-container');
    if (mainContainer) {
        mainContainer.addEventListener('change', function(e) {
            if (e.target.name === 'rot-modo') {
                window.trocarModoRoteirizador(e.target.value);
            } else if (e.target.id === 'trip-origem') {
                window.filtrarCargasRoteirizador();
            } else if (e.target.id === 'chk-all-roteiro') {
                window.toggleAllRoteiro(e.target);
            } else if (e.target.classList.contains('chk-roteiro')) {
                window.atualizarResumoCarga();
            }
        });

        mainContainer.addEventListener('click', function(e) {
            if (e.target.closest('#btn-gerar-oe')) {
                window.gerarOrdemEmbarque();
            }
        });
    }

    container.appendChild(clone);

    await carregarDropdownOrigemItinerarios();
    
    // Inicializa o Mapa do Leaflet centrado no Brasil
    setTimeout(() => {
        if(mapaRoteiro) { mapaRoteiro.remove(); }
        mapaRoteiro = L.map('mapa-roteirizador').setView([-14.235, -51.925], 4);
        L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
            attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
        }).addTo(mapaRoteiro);
        mapaMarkers = L.layerGroup().addTo(mapaRoteiro);
        
        // Puxa os dados iniciais
        trocarModoRoteirizador('INBOUND');
    }, 300);
}

window.trocarModoRoteirizador = async function(modo) {
    window.roteirizadorModo = modo;
    document.getElementById('legenda-tabela').innerText = `1. SELECIONE AS CARGAS PARA A ORDEM DE EMBARQUE (${modo})`;
    const tbody = document.getElementById('tbody-roteirizador');
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Buscando base de dados ${modo}...</td></tr>`;
    
    // Limpa a interface do mapa
    mapaMarkers.clearLayers();
    if(window.mapaLinha) mapaRoteiro.removeLayer(window.mapaLinha);
    document.getElementById('lista-sequencia').innerHTML = 'Selecione as cargas para gerar a rota...';
    document.getElementById('btn-gerar-oe').disabled = true;
    document.getElementById('btn-gerar-oe').style.opacity = '0.5';

    let pedidos = [];
    try {
        if (modo === 'INBOUND') {
            pedidos = await StorageManager.getPedidosInbound();
        } else {
            const snap = await db.collection('pedidos_outbound').get();
            pedidos = snap.docs.map(d => ({ id_doc: d.id, ...d.data() }));
        }
    } catch(e) { console.warn("Coleção vazia ou erro:", e); }

    window.cacheValidadosAll = pedidos.filter(p => p.status === 'VALIDADO (PRONTO P/ ROTEIRIZAR)');
    window.cacheValidados = [...window.cacheValidadosAll];

    if (window.cacheValidados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:#888;">Nenhuma carga ${modo} aguardando roteirização.</td></tr>`;
        return;
    }

    tbody.innerHTML = window.cacheValidados.map(p => {
        let corTipo = '#00D4FF';
        if(modo === 'INBOUND') {
            if(p.tipo === 'DEVOLUÇÃO') corTipo = '#FF8200';
            if(p.tipo === 'SAC INBOUND') corTipo = '#FF3131';
            if(p.tipo === 'TRANSFERÊNCIA') corTipo = '#39FF14';
        } else {
            corTipo = 'var(--eletra-orange)';
        }

        let parceiro = modo === 'INBOUND' ? p.fornecedorNome : (p.clienteNome || p.destinatarioNome || 'Cliente');
        let cidadeOrigem = modo === 'INBOUND' ? p.coletaCidadeUF : (p.origemLocal || 'Hub Eletra');
        let cidadeDestino = modo === 'INBOUND' ? p.destinoLocal : (p.entregaCidadeUF || p.destinoLocal || 'Destino');
        let idVisor = p.inboundId || p.outboundId || p.id_doc.substring(0,6).toUpperCase();
        let tagTipo = p.tipo ? `<strong style="color:${corTipo}; font-size:0.75rem;">${p.tipo}</strong><br>` : '';

        return `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td style="text-align:center;">
                <input type="checkbox" class="chk-roteiro" value="${p.id_doc}" data-cor="${corTipo}" style="transform: scale(1.3); cursor:pointer;">
            </td>
            <td>
                <span style="font-size:0.65rem; background:#333; padding:2px 4px; border-radius:3px; color:${corTipo}; border:1px solid ${corTipo};">ID: ${idVisor}</span><br>
                <strong>${parceiro}</strong>
            </td>
            <td>${tagTipo}<span style="font-size:0.7rem; color:#888;">De: ${cidadeOrigem}</span><br><span style="font-size:0.7rem; color:#888;">Para: ${cidadeDestino}</span></td>
            <td>${parseFloat(p.pesoKg||0).toFixed(2)} Kg<br><span style="font-size:0.7rem; color:#888;">${p.volumes||0} Vol(s) - ${p.embalagem||'N/A'}</span></td>
            <td>R$ ${parseFloat(p.valorMercadoria||0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
        </tr>`;
    }).join('');
}

window.filtrarCargasRoteirizador = function() {
    let modo = window.roteirizadorModo;
    let filtroHub = document.getElementById('trip-origem').value.toLowerCase().trim();
    
    // O Hub Base agora atua ESTRITAMENTE como filtro de UI da tabela.
    window.cacheValidados = window.cacheValidadosAll.filter(p => {
        if(!filtroHub) return true;
        let strToMatch = '';
        if (modo === 'INBOUND') {
            strToMatch = (p.destinoLocal || p.destinoLocalOficial || p.entregaCidadeUFOficial || p.entregaCidadeUF || '').toLowerCase();
        } else {
            strToMatch = (p.origemLocal || p.origemLocalOficial || p.coletaCidadeUFOficial || p.coletaCidadeUF || 'eletra itaitinga').toLowerCase();
        }
        return strToMatch.includes(filtroHub);
    });

    const tbody = document.getElementById('tbody-roteirizador');
    if (window.cacheValidados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:#888;">Nenhuma carga ${modo} compatível com este Hub.</td></tr>`;
        atualizarResumoCarga();
        return;
    }

    tbody.innerHTML = window.cacheValidados.map(p => {
        let corTipo = '#00D4FF';
        if(modo === 'INBOUND') {
            if(p.tipo === 'DEVOLUÇÃO') corTipo = '#FF8200';
            if(p.tipo === 'SAC INBOUND') corTipo = '#FF3131';
            if(p.tipo === 'TRANSFERÊNCIA') corTipo = '#39FF14';
        } else {
            corTipo = 'var(--eletra-orange)';
        }

        let parceiro = modo === 'INBOUND' ? p.fornecedorNome : (p.clienteNome || p.destinatarioNome || 'Cliente');
        let cidadeOrigem = modo === 'INBOUND' ? p.coletaCidadeUF : (p.origemLocal || 'Hub Eletra');
        let cidadeDestino = modo === 'INBOUND' ? p.destinoLocal : (p.entregaCidadeUF || p.destinoLocal || 'Destino');
        let idVisor = p.inboundId || p.outboundId || p.id_doc.substring(0,6).toUpperCase();
        let tagTipo = p.tipo ? `<strong style="color:${corTipo}; font-size:0.75rem;">${p.tipo}</strong><br>` : '';

        return `
        <tr style="border-bottom:1px solid #333;" class="row-hover">
            <td style="text-align:center;">
                <input type="checkbox" class="chk-roteiro" value="${p.id_doc}" data-cor="${corTipo}" style="transform: scale(1.3); cursor:pointer;">
            </td>
            <td>
                <span style="font-size:0.65rem; background:#333; padding:2px 4px; border-radius:3px; color:${corTipo}; border:1px solid ${corTipo};">ID: ${idVisor}</span><br>
                <strong>${parceiro}</strong>
            </td>
            <td>${tagTipo}<span style="font-size:0.7rem; color:#888;">De: ${cidadeOrigem}</span><br><span style="font-size:0.7rem; color:#888;">Para: ${cidadeDestino}</span></td>
            <td>${parseFloat(p.pesoKg||0).toFixed(2)} Kg<br><span style="font-size:0.7rem; color:#888;">${p.volumes||0} Vol(s) - ${p.embalagem||'N/A'}</span></td>
            <td>R$ ${parseFloat(p.valorMercadoria||0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
        </tr>`;
    }).join('');
    
    atualizarResumoCarga();
}

async function getCoordinates(cidadeUF) {
    if (!cidadeUF || !cidadeUF.includes('/')) return null;
    const partes = cidadeUF.split('/');
    const cidade = partes[0].trim();
    const uf = partes[1].trim();
    const query = encodeURIComponent(`${cidade}, ${uf}, Brazil`);
    
    try {
        let res = await fetch(`https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1`);
        let data = await res.json();
        if(data && data.length > 0) return { lat: data[0].lat, lon: data[0].lon };
    } catch(e) { console.error("Erro geocoding", e); }
    return null;
}

async function getRouteDistanceKm(coords) {
    if (!coords || coords.length < 2) return null;
    const routeString = coords.join(';');
    try {
        let osrmRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${routeString}?overview=false&alternatives=false&steps=false`);
        let routeData = await osrmRes.json();
        if(routeData.routes && routeData.routes.length > 0) {
            return Number((routeData.routes[0].distance / 1000).toFixed(2));
        }
    } catch (e) {
        console.error("Erro OSRM", e);
    }
    return null;
}

window.calcularRotaGoogle = async function() {
    const origemCep = document.getElementById('iti-cep-origem').value.replace(/\D/g, '');
    const origemCid = document.getElementById('iti-cid-origem').value;
    if(!origemCep || origemCid.includes('Aguardando')) { notify("Insira um CEP de Origem válido.", "error"); return; }
    let paradasCidades = [];
    for(let i=1; i<=5; i++) {
        let cep = document.getElementById(`iti-cep-${i}`).value.replace(/\D/g, '');
        let cid = document.getElementById(`iti-cid-${i}`).value;
        if(cep.length === 8 && cid && !cid.includes('Aguardando')) {
            paradasCidades.push(cid);
        }
    }
    if(paradasCidades.length === 0) { notify("Insira pelo menos um destino válido.", "error"); return; }
    notify("Mapeando coordenadas (OpenStreetMap)...", "info");
    // 1. Busca Coordenadas
    let coords = [];
    let coordOrigem = await getCoordinates(origemCid);
    if(coordOrigem) coords.push(`${coordOrigem.lon},${coordOrigem.lat}`);
    for(let cid of paradasCidades) {
        let coordDest = await getCoordinates(cid);
        if(coordDest) coords.push(`${coordDest.lon},${coordDest.lat}`);
    }
    if(coords.length < 2) {
        notify("Erro ao localizar cidades no mapa. Verifique os CEPs.", "error");
        return;
    }
    notify("Calculando rota rodoviária...", "info");
    // 2. Traça a rota e pega a distância usando OSRM
    let distanciaTotalKm = await getRouteDistanceKm(coords);
    if(distanciaTotalKm === null) {
        notify("Não foi possível traçar rota rodoviária entre estes pontos.", "error");
        return;
    }
    // 3. FÓRMULA OFICIAL DE LEAD TIME (Sua Regra Exata)
    // Deslocamento médio: 500 km por dia (Arredondado para cima)
    let diasDeslocamento = Math.ceil(distanciaTotalKm / 500);
    // Disponibilização de frota: > 1000km = 1 dia, senão 0.5 dia (12h)
    let tempoDisponibilizacao = distanciaTotalKm > 1000 ? 1 : 0.5;
    let leadTimeTotal = diasDeslocamento + tempoDisponibilizacao;
    // Atualiza a Interface
    document.getElementById('iti-distancia').value = distanciaTotalKm;
    document.getElementById('iti-leadtime').value = leadTimeTotal;

    notify("Cálculo de Rota Real Concluído!", "success");
}

// Carrega os hubs/armazéns para o dropdown de origem dos itinerários como filtro
window.carregarDropdownOrigemItinerarios = async function() {
    const itinerariosDB = await StorageManager.getItinerarios();
    const hubs = itinerariosDB.filter(i => i.isArmazem === true);
    const select = document.getElementById('trip-origem');
    if (select) {
        let options = '<option value="">-- Todos os Hubs / Sem Filtro --</option>';
        options += hubs.map(h => `<option value="${h.nomePonto}">${h.nomePonto} (${h.cidadeUF})</option>`).join('');
        select.innerHTML = options;
    }
}

// Função para marcar/desmarcar todos os checkboxes da tabela de roteirização
window.toggleAllRoteiro = function(masterCheckbox) {
    const checkboxes = document.querySelectorAll('.chk-roteiro');
    checkboxes.forEach(chk => chk.checked = masterCheckbox.checked);
    atualizarResumoCarga();
}

window.mapaLinha = null;

window.atualizarResumoCarga = async function() {
    const checkboxes = document.querySelectorAll('.chk-roteiro:checked');
    const idsSelecionados = Array.from(checkboxes).map(chk => chk.value);
    
    let totalPeso = 0;
    let totalVol = 0;
    let totalValor = 0;
    let cargasSelecionadas = [];

    window.cacheValidados.forEach(p => {
        if(idsSelecionados.includes(p.id_doc)) {
            totalPeso += parseFloat(p.pesoKg || 0);
            totalVol += parseInt(p.volumes || 0);
            totalValor += parseFloat(p.valorMercadoria || 0);
            let chkDom = document.querySelector(`.chk-roteiro[value="${p.id_doc}"]`);
            p.corPin = chkDom ? chkDom.getAttribute('data-cor') : '#00D4FF';
            cargasSelecionadas.push(p);
        }
    });

    document.getElementById('res-peso').innerText = `${totalPeso.toFixed(2)} Kg`;
    document.getElementById('res-vol').innerText = `${totalVol} Vol (~${Math.ceil(totalVol / 15)} Plts)`;
    document.getElementById('res-valor').innerText = `R$ ${totalValor.toLocaleString('pt-BR', {minimumFractionDigits: 2})}`;

    let veiculo = "-";
    if (totalPeso > 0) {
        if (totalPeso <= 600) veiculo = "Fiorino / Van";
        else if (totalPeso <= 1500) veiculo = "Hyundai HR / Kia Bongo";
        else if (totalPeso <= 4000) veiculo = "Caminhão 3/4";
        else if (totalPeso <= 7000) veiculo = "Caminhão Toco";
        else if (totalPeso <= 14000) veiculo = "Caminhão Truck";
        else veiculo = "Carreta (Extrapesado)";
    }
    document.getElementById('res-veiculo').innerText = veiculo;

    const btnGerar = document.getElementById('btn-gerar-oe');
    const painelSeq = document.getElementById('lista-sequencia');

    if(idsSelecionados.length === 0) {
        btnGerar.disabled = true;
        btnGerar.style.opacity = '0.5';
        btnGerar.style.cursor = 'not-allowed';
        if(painelSeq) painelSeq.innerHTML = 'Selecione as cargas para gerar a rota...';
        if (mapaMarkers) mapaMarkers.clearLayers();
        if(window.mapaLinha) mapaRoteiro.removeLayer(window.mapaLinha);
        mapaRoteiro.setView([-14.235, -51.925], 4);
        return;
    }

    // --- VALIDAÇÃO CRUZADA COM ITINERÁRIOS OFICIAIS (BLINDADA CONTRA ERROS DE 'toLowerCase') ---
    const itinerariosOficiais = await StorageManager.getItinerarios();
    const hubsLogisticos = itinerariosOficiais.filter(i => i.isArmazem === true);

    let erroItinerario = false;
    let msgErroItinerario = "";
    let entidadeFaltante = "";
    
    const encontrarPontoSeguro = (stringBusca) => {
        if (!stringBusca || stringBusca.trim() === '') return null;
        let sBusca = stringBusca.toLowerCase().trim();
        return itinerariosOficiais.find(iti => {
            if (!iti.nomePonto) return false;
            let nomePontoLower = iti.nomePonto.toLowerCase().trim();
            let entidadeLower = iti.entidadeVinculada ? iti.entidadeVinculada.toLowerCase().trim() : "";
            
            if (nomePontoLower === sBusca || sBusca.includes(nomePontoLower) || nomePontoLower.includes(sBusca)) {
                if (nomePontoLower.length > 2) return true; 
            }
            if (entidadeLower && (entidadeLower.includes(sBusca) || sBusca.includes(entidadeLower))) {
                if (sBusca.length > 2) return true;
            }
            return false;
        });
    };
    
    for (let carga of cargasSelecionadas) {
        let isOutbound = window.roteirizadorModo === 'OUTBOUND';
        let stringOrigem = isOutbound ? (carga.origemLocal || 'Eletra Matriz') : (carga.fornecedorNome || carga.coletaEndereco || '').trim();
        let stringDestino = isOutbound ? (carga.clienteNome || carga.destinoLocal || '').trim() : (carga.destinoLocal || '').trim();

        if (!isOutbound) { // INBOUND
            // Procura qual o Hub de Destino usando a stringDestino exata
            let hubDestino = hubsLogisticos.find(h => {
                if(!h.nomePonto) return false;
                return stringDestino.toLowerCase().includes(h.nomePonto.toLowerCase());
            });

            if (!hubDestino) {
                erroItinerario = true;
                msgErroItinerario = `INBOUND EXIGE DESTINO HUB: '${stringDestino}' não é um Armazém oficial.`;
                break;
            }
            
            // INJEÇÃO ABSOLUTA DA COORDENADA DO DESTINO (HUB)
            carga.destinoLatLng = { lat: parseFloat(hubDestino.lat || hubDestino.latitude), lng: parseFloat(hubDestino.lng || hubDestino.longitude) };
            carga.destinoLocalOficial = hubDestino.nomePonto;
            carga.entregaCidadeUFOficial = hubDestino.cidadeUF;

            // Valida a Origem (Fornecedor)
            let origemOficial = encontrarPontoSeguro(stringOrigem);
            if (!origemOficial) {
                erroItinerario = true;
                entidadeFaltante = stringOrigem; 
                msgErroItinerario = `A Coleta '${stringOrigem}' não possui coordenadas na base de Itinerários.`;
                break;
            }
            // INJEÇÃO ABSOLUTA DA COORDENADA DE ORIGEM
            carga.origemLatLng = { lat: parseFloat(origemOficial.lat || origemOficial.latitude), lng: parseFloat(origemOficial.lng || origemOficial.longitude) };
            carga.fornecedorNomeOficial = origemOficial.nomePonto;
            carga.coletaEnderecoOficial = origemOficial.endereco || carga.coletaEndereco;
            carga.coletaCidadeUFOficial = origemOficial.cidadeUF || carga.coletaCidadeUF;
            
        } else { // OUTBOUND
            let hubOrigem = hubsLogisticos.find(h => {
                if(!h.nomePonto) return false;
                return stringOrigem.toLowerCase().includes(h.nomePonto.toLowerCase());
            });
            
            if (!hubOrigem) {
                erroItinerario = true;
                msgErroItinerario = `OUTBOUND EXIGE ORIGEM HUB: '${stringOrigem}' não é um Armazém oficial.`;
                break;
            }
            // INJEÇÃO DA COORDENADA DE ORIGEM (HUB)
            carga.origemLatLng = { lat: parseFloat(hubOrigem.lat || hubOrigem.latitude), lng: parseFloat(hubOrigem.lng || hubOrigem.longitude) };
            carga.origemLocalOficial = hubOrigem.nomePonto;
            carga.coletaCidadeUFOficial = hubOrigem.cidadeUF;

            // Valida o Destino (Cliente)
            let destinoOficial = encontrarPontoSeguro(stringDestino);
            if (!destinoOficial) {
                erroItinerario = true;
                entidadeFaltante = stringDestino; 
                msgErroItinerario = `A Entrega '${stringDestino}' não possui coordenadas na base de Itinerários.`;
                break;
            }
            // INJEÇÃO DA COORDENADA DE DESTINO
            carga.destinoLatLng = { lat: parseFloat(destinoOficial.lat || destinoOficial.latitude), lng: parseFloat(destinoOficial.lng || destinoOficial.longitude) };
            carga.clienteNomeOficial = destinoOficial.nomePonto;
            carga.destinoLocalOficial = destinoOficial.endereco || carga.destinoLocal;
            carga.entregaCidadeUFOficial = destinoOficial.cidadeUF || carga.entregaCidadeUF;
        }
    }

    if (erroItinerario) {
        btnGerar.disabled = true;
        btnGerar.style.opacity = '0.5';
        btnGerar.style.cursor = 'not-allowed';
        btnGerar.innerText = '⚠️ CADASTRAR ITINERÁRIOS ANTES';
        
        if(painelSeq) {
             painelSeq.innerHTML = `
                <div style="background:rgba(255,49,49,0.1); padding:10px; border-left:3px solid #FF3131; border-radius:4px;">
                    <strong style="color:#FF3131;"><i class="fa-solid fa-lock"></i> BLOQUEIO DE ROTEIRIZAÇÃO</strong><br><br>
                    <span style="color:#D1D1D1; font-size:0.8rem;">${msgErroItinerario}</span><br><br>
                    <button class="mark-btn" style="width:100%; border-color:var(--eletra-aqua); color:var(--eletra-aqua); padding:10px;" onclick="abrirCadastroRapidoItinerario('${entidadeFaltante.replace(/'/g, "\\'")}')">
                        <i class="fa-solid fa-map-location-dot"></i> CADASTRAR ITINERÁRIO AGORA
                    </button>
                </div>`;
        }
        if (mapaMarkers) mapaMarkers.clearLayers();
        if(window.mapaLinha) mapaRoteiro.removeLayer(window.mapaLinha);
        return; 
    }

    btnGerar.disabled = false;
    btnGerar.style.opacity = '1';
    btnGerar.style.cursor = 'pointer';
    btnGerar.innerHTML = `<i class="fa-solid fa-truck-fast"></i> GERAR O.E. (${window.roteirizadorModo})`;

    // --- DESENHO DO MAPA E DA SEQUÊNCIA ESTRITAMENTE LÓGICA ---
    if (mapaMarkers) mapaMarkers.clearLayers();
    if (window.mapaLinha) mapaRoteiro.removeLayer(window.mapaLinha);
    
    let sequenciaCoords = [];
    let bounds = [];
    let htmlSequencia = '';
    
    let isOutbound = window.roteirizadorModo === 'OUTBOUND';

    // Determina o Hub âncora a partir da PRIMEIRA carga selecionada e validada (O filtro de UI não importa aqui)
    let hubOficial = isOutbound 
        ? hubsLogisticos.find(h => cargasSelecionadas[0].origemLocalOficial === h.nomePonto)
        : hubsLogisticos.find(h => cargasSelecionadas[0].destinoLocalOficial === h.nomePonto);

    // Se OUTBOUND, a origem (HUB) é o ponto zero do mapa
    if (isOutbound && hubOficial && hubOficial.lat) {
        let lat = parseFloat(hubOficial.lat || hubOficial.latitude);
        let lng = parseFloat(hubOficial.lng || hubOficial.longitude);
        sequenciaCoords.push([lat, lng]);
        bounds.push([lat, lng]);
        
        let iconOrig = L.divIcon({ className: 'custom-pin', html: `<div style="background-color:var(--eletra-aqua); width:24px; height:24px; border-radius:4px; border:2px solid white; color:black; font-weight:bold; font-size:12px; text-align:center; line-height:20px;">O</div>` });
        L.marker([lat, lng], {icon: iconOrig}).bindPopup(`<b>Ponto de Partida</b><br>${hubOficial.nomePonto}`).addTo(mapaMarkers);
        
        htmlSequencia += `<div style="border-left: 2px solid var(--eletra-aqua); padding-left: 10px; margin-bottom: 10px;">
            <strong style="color:white;"><i class="fa-solid fa-play" style="color:var(--eletra-aqua);"></i> Partida:</strong> <span style="color:var(--eletra-aqua);">${hubOficial.nomePonto}</span>
        </div>`;
    }

    // Loop das Cargas (Pontos intermediários)
    cargasSelecionadas.forEach((carga, i) => {
        if (!isOutbound) { // INBOUND: Sequência de Fornecedores (Origens)
            let lat = parseFloat(carga.origemLatLng.lat);
            let lng = parseFloat(carga.origemLatLng.lng);
            sequenciaCoords.push([lat, lng]);
            bounds.push([lat, lng]);
            
            let iconCol = L.divIcon({ className: 'custom-pin', html: `<div style="background-color:${carga.corPin}; width:22px; height:22px; border-radius:50%; border:2px solid white; color:black; font-weight:bold; font-size:12px; text-align:center; line-height:18px;">${i+1}</div>` });
            L.marker([lat, lng], {icon: iconCol}).bindPopup(`<b>${i+1}º Ponto (Coleta)</b><br>${carga.fornecedorNomeOficial}`).addTo(mapaMarkers);
            
            htmlSequencia += `<div style="border-left: 2px solid ${carga.corPin}; padding-left: 10px; margin-bottom: 10px;">
                <strong style="color:white;">${i+1}º Ponto (Coleta):</strong> <span style="color:${carga.corPin};">${carga.coletaCidadeUFOficial}</span><br>
                <span style="font-size:0.65rem; color:#aaa;">Carga: ${carga.pesoKg}kg | ${carga.volumes} vol | ${carga.fornecedorNomeOficial}</span>
            </div>`;
        } else { // OUTBOUND: Sequência de Clientes (Destinos)
            let lat = parseFloat(carga.destinoLatLng.lat);
            let lng = parseFloat(carga.destinoLatLng.lng);
            sequenciaCoords.push([lat, lng]);
            bounds.push([lat, lng]);
            
            let iconEnt = L.divIcon({ className: 'custom-pin', html: `<div style="background-color:${carga.corPin}; width:22px; height:22px; border-radius:50%; border:2px solid white; color:black; font-weight:bold; font-size:12px; text-align:center; line-height:18px;">${i+1}</div>` });
            L.marker([lat, lng], {icon: iconEnt}).bindPopup(`<b>${i+1}º Ponto (Entrega)</b><br>${carga.clienteNomeOficial}`).addTo(mapaMarkers);
            
            htmlSequencia += `<div style="border-left: 2px solid ${carga.corPin}; padding-left: 10px; margin-bottom: 10px;">
                <strong style="color:white;">${i+1}º Ponto (Entrega):</strong> <span style="color:${carga.corPin};">${carga.entregaCidadeUFOficial}</span><br>
                <span style="font-size:0.65rem; color:#aaa;">Carga: ${carga.pesoKg}kg | ${carga.volumes} vol | ${carga.clienteNomeOficial}</span>
            </div>`;
        }
    });

    // Se INBOUND, O Destino (HUB) é garantidamente o ÚLTIMO ponto do mapa
    if (!isOutbound && hubOficial && hubOficial.lat) {
        let lat = parseFloat(hubOficial.lat || hubOficial.latitude);
        let lng = parseFloat(hubOficial.lng || hubOficial.longitude);
        sequenciaCoords.push([lat, lng]);
        bounds.push([lat, lng]);
        
        let iconDest = L.divIcon({ className: 'custom-pin', html: `<div style="background-color:#39FF14; width:24px; height:24px; border-radius:4px; border:2px solid white; color:black; font-weight:bold; font-size:12px; text-align:center; line-height:20px;">D</div>` });
        L.marker([lat, lng], {icon: iconDest}).bindPopup(`<b>Destino Final (Hub)</b><br>${hubOficial.nomePonto}`).addTo(mapaMarkers);
        
        htmlSequencia += `<div style="border-left: 2px solid #39FF14; padding-left: 10px; margin-bottom: 10px;">
            <strong style="color:white;"><i class="fa-solid fa-flag-checkered" style="color:#39FF14;"></i> Destino Final:</strong> <span style="color:#39FF14;">${hubOficial.nomePonto}</span>
        </div>`;
    }

    if(painelSeq) painelSeq.innerHTML = htmlSequencia;
    
    // --- DESENHO DE ROTA REALISTA (OSRM GEOMETRY) ---
    if(sequenciaCoords.length > 1) {
        let coordsStr = sequenciaCoords.map(c => `${c[1]},${c[0]}`).join(';');
        
        try {
            // Efeito visual de carregamento pro usuário saber que o satélite está calculando a KM
            if (document.getElementById('res-km')) document.getElementById('res-km').innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ...';
            
            let osrmRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`);
            let routeData = await osrmRes.json();
            
            if (routeData.routes && routeData.routes.length > 0) {
                // Desenha a linha no mapa
                let latLngs = routeData.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
                window.mapaLinha = L.polyline(latLngs, {color: 'var(--eletra-orange)', weight: 4, opacity: 0.8}).addTo(mapaRoteiro);
                
                // EXTRAI A DISTÂNCIA MATEMÁTICA (A API devolve em metros, dividimos por 1000)
                let distanciaMts = routeData.routes[0].distance;
                let distanciaKm = (distanciaMts / 1000).toFixed(2);
                
                if (document.getElementById('res-km')) document.getElementById('res-km').innerText = `${distanciaKm} km`;
                
                // Salva na memória RAM para a OE usar depois
                window.distanciaRotaAtual = parseFloat(distanciaKm);
                
            } else {
                window.mapaLinha = L.polyline(sequenciaCoords, {color: 'var(--eletra-orange)', dashArray: '5, 10', weight: 3}).addTo(mapaRoteiro);
                if (document.getElementById('res-km')) document.getElementById('res-km').innerText = 'Erro na Rota';
            }
        } catch(e) {
            console.error("Erro ao traçar rota real OSRM:", e);
            window.mapaLinha = L.polyline(sequenciaCoords, {color: 'var(--eletra-orange)', dashArray: '5, 10', weight: 3}).addTo(mapaRoteiro);
            if (document.getElementById('res-km')) document.getElementById('res-km').innerText = 'Sem GPS';
        }
    } else {
        if (document.getElementById('res-km')) document.getElementById('res-km').innerText = '0 km';
        window.distanciaRotaAtual = 0;
    }
    
    if(bounds.length > 0) mapaRoteiro.fitBounds(bounds, {padding: [50, 50]});
}

// Função para gerar a Ordem de Embarque com as cargas selecionadas
// ============================================================================
// GERAÇÃO DA ORDEM DE EMBARQUE COM VALIDADOR ESPACIAL (ÉPICO 2)
// ============================================================================

window.gerarOrdemEmbarque = async function() {
    const checkboxes = document.querySelectorAll('.chk-roteiro:checked');
    const idsSelecionados = Array.from(checkboxes).map(chk => chk.value);
    if(idsSelecionados.length === 0) return;
    
    const btn = document.getElementById('btn-gerar-oe');
    const textoOriginal = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> CALCULANDO FÍSICA E GERANDO O.E...';
    btn.disabled = true;

    try {
        const itinerariosOficiais = await StorageManager.getItinerarios();
        const hubsLogisticos = itinerariosOficiais.filter(i => i.isArmazem === true);

        // Descobre o Hub Oficial a partir da carga
        let isOutbound = window.roteirizadorModo === 'OUTBOUND';
        let cargaReferencia = window.cacheValidados.find(p => p.id_doc === idsSelecionados[0]);
        let hubNameBusca = isOutbound ? cargaReferencia.origemLocalOficial : cargaReferencia.destinoLocalOficial;
        
        let hubOficial = hubsLogisticos.find(h => {
             if(!h.nomePonto) return false;
             return hubNameBusca.toLowerCase().includes(h.nomePonto.toLowerCase());
        });
        
        if (!hubOficial) {
            if(typeof notify === 'function') notify("Falha crítica: O Hub Base vinculado às cargas não foi encontrado.", "error");
            btn.innerHTML = textoOriginal;
            btn.disabled = false;
            return;
        }
        
        const hubBaseNome = hubOficial.nomePonto;

        if(!confirm(`Confirma a geração da Ordem de Embarque ${window.roteirizadorModo} vinculada ao polo: ${hubBaseNome}?`)) {
            btn.innerHTML = textoOriginal;
            btn.disabled = false;
            return;
        }

        let cidHub = (hubOficial.cidadeUF || '').split('/')[0] || '';
        let estHub = (hubOficial.cidadeUF || '').split('/')[1] || '';

        const hoje = new Date();
        const prefixo = `OE-${hoje.getFullYear()}${String(hoje.getMonth()+1).padStart(2,'0')}${String(hoje.getDate()).padStart(2,'0')}`;
        const seq = Math.floor(Math.random() * 9000) + 1000; 
        const oeID = `${prefixo}-${seq}`; 

        // ====================================================================
        // ÉPICO 2: O MOTOR DE WAIVER (OTD ABONADO) - Validador Matemático
        // ====================================================================
        const distanciaTotal = window.distanciaRotaAtual || 0;
        const qtdParadasIniciais = idsSelecionados.length;
        
        // CÁLCULO FÍSICO: 600km por dia de deslocamento + 6h (0.25 de um dia) de doca por paragem
        const diasFisicosNecessarios = (distanciaTotal / 600) + (qtdParadasIniciais * 0.25);
        let flagWaiverGeralAtivada = false;

        let paradasEstruturadas = window.cacheValidados
            .filter(p => idsSelecionados.includes(p.id_doc))
            .map(carga => {
                
                // Validação Individual do SLA por Entrega/Coleta
                let otdAbonado = false;
                if (carga.dtSugeridaEntrega) {
                    // Adiciona as horas ao Alvo para uma matemática de fuso horário mais segura
                    let dataAlvo = new Date(`${carga.dtSugeridaEntrega}T12:00:00`); 
                    let diffTime = dataAlvo.getTime() - hoje.getTime();
                    let diasDisponiveisComercial = diffTime / (1000 * 3600 * 24);
                    
                    // SE A FÍSICA SUPERAR A EXIGÊNCIA DO ERP, ATIVA O PERDÃO DA TRANSPORTADORA
                    if (diasDisponiveisComercial < diasFisicosNecessarios) {
                        otdAbonado = true;
                        flagWaiverGeralAtivada = true;
                    }
                }

                return {
                    id_pedido: carga.id_doc,
                    inboundId: carga.inboundId || carga.outboundId,
                    cliente: isOutbound ? (carga.clienteNomeOficial || carga.clienteNome || 'Cliente') : (carga.fornecedorNomeOficial || carga.fornecedorNome || carga.coletaEndereco || 'Fornecedor'),
                    endereco: isOutbound ? (carga.destinoLocalOficial || carga.destinoLocal) : (carga.coletaEnderecoOficial || carga.coletaEndereco),
                    cidade: isOutbound ? (carga.entregaCidadeUFOficial || carga.entregaCidadeUF || '').split('/')[0] : (carga.coletaCidadeUFOficial || carga.coletaCidadeUF || '').split('/')[0],
                    estado: isOutbound ? (carga.entregaCidadeUFOficial || carga.entregaCidadeUF || '').split('/')[1] : (carga.coletaCidadeUFOficial || carga.coletaCidadeUF || '').split('/')[1],
                    lat: isOutbound ? parseFloat(carga.destinoLatLng?.lat || 0) : parseFloat(carga.origemLatLng?.lat || 0),
                    lng: isOutbound ? parseFloat(carga.destinoLatLng?.lng || 0) : parseFloat(carga.origemLatLng?.lng || 0),
                    dtSugeridaEntrega: carga.dtSugeridaEntrega || '',
                    otdAbonado: otdAbonado, // INJEÇÃO DA FLAG DE PROTEÇÃO AQUI
                        fispq: carga.fispq || 'NÃO',
                        fragil: carga.fragil || 'NÃO',
                        obs: carga.obs || carga.logisticaObs || '',
                        contatoNome: carga.contatoNome || '',
                        contatoTel: carga.contatoTel || '',
                        contatoEmail: carga.contatoEmail || '',
                    cargas: [{
                        nf: carga.notasFiscais || 'N/A',
                        ped: carga.referenciaPrincipal,
                        qtd: carga.volumes,
                        valor: carga.valorMercadoria,
                        peso: carga.pesoKg
                    }]
                };
            });

        // Adiciona o Hub Dinâmico na ponta correta da O.E. Sequencial
        if (window.roteirizadorModo === 'INBOUND') {
            paradasEstruturadas.push({ cliente: `Destino Final (${hubOficial.nomePonto})`, endereco: hubOficial.endereco || '', cidade: cidHub, estado: estHub, lat: parseFloat(hubOficial.lat || hubOficial.latitude), lng: parseFloat(hubOficial.lng || hubOficial.longitude), cargas: [] });
        } else {
            paradasEstruturadas.unshift({ cliente: `Coleta Inicial (${hubOficial.nomePonto})`, endereco: hubOficial.endereco || '', cidade: cidHub, estado: estHub, lat: parseFloat(hubOficial.lat || hubOficial.latitude), lng: parseFloat(hubOficial.lng || hubOficial.longitude), cargas: [] });
        }

        const payloadOE = {
            id_doc: oeID, 
            status: 'AGUARDANDO PUBLICAÇÃO',
            tipoOperacao: window.roteirizadorModo,
            pedidosVinculados: idsSelecionados,
            pesoTotal: parseFloat(document.getElementById('res-peso').innerText),
            veiculoSugerido: document.getElementById('res-veiculo').innerText,
            valorTotalStr: document.getElementById('res-valor').innerText,
            distanciaKm: distanciaTotal,
            slaWaiverAlert: flagWaiverGeralAtivada, // Alerta gravado a nível global na O.E. para a Torre de Controlo
            paradas: paradasEstruturadas,
            dataCriacao: new Date().toISOString(),
            criadoPor: window.CURRENT_USER ? window.CURRENT_USER.name : 'Sistema',
            historico: [{
                data: new Date().toISOString(),
                usuario: window.CURRENT_USER ? window.CURRENT_USER.name : 'Sistema',
                evento: `Ordem de Embarque ${window.roteirizadorModo} gerada. Waiver OTD Automático: ${flagWaiverGeralAtivada ? 'ATIVADO (Rota excede o Transit Time físico)' : 'INATIVO'}.`
            }]
        };

        const colecaoOE = window.roteirizadorModo === 'INBOUND' ? 'ordens_embarque_inbound' : 'ordens_embarque_outbound';
        await db.collection(colecaoOE).doc(oeID).set(payloadOE);

        const colecaoAtualizacao = window.roteirizadorModo === 'INBOUND' ? 'pedidos_inbound' : 'pedidos_outbound';
        
        // Transação Otimizada (Batch) para atualizar todos os pedidos originais de uma vez
        let batchUpdate = db.batch();
        for (let id of idsSelecionados) {
            const docRef = db.collection(colecaoAtualizacao).doc(id);
            const paradaReferencia = paradasEstruturadas.find(p => p.id_pedido === id);
            
            batchUpdate.update(docRef, { 
                status: 'ROTEIRIZADO (O.E. GERADA)', 
                oeVinculada: oeID,
                otdAbonado: paradaReferencia ? paradaReferencia.otdAbonado : false,
                historico: firebase.firestore.FieldValue.arrayUnion({
                    data: new Date().toISOString(),
                    usuario: window.CURRENT_USER ? window.CURRENT_USER.name : 'Sistema',
                    evento: `Carga vinculada à O.E: ${oeID}. Proteção Waiver OTD: ${(paradaReferencia && paradaReferencia.otdAbonado) ? 'Ativada (Prazo irreal)' : 'Não necessária'}.`
                })
            });
        }
        await batchUpdate.commit();

        if (typeof notify === 'function') {
            notify(`Sucesso! Ordem de Embarque ${oeID} gerada.`, "success");
            // Notificação visual do Waiver para o Analista de Planeamento
            if (flagWaiverGeralAtivada) {
                setTimeout(() => notify("SLA WAIVER: Pelo menos uma data de entrega era irreal. A transportadora foi isenta de penalização (OTD Abonado).", "warning"), 1500);
            }
        }
        
        trocarModoRoteirizador(window.roteirizadorModo); 
        setTimeout(() => { if (typeof loadPage === 'function') loadPage('Ordens de embarque', 'PLANEJAMENTO'); }, 2000);

    } catch (error) {
        console.error("Erro ao gerar O.E.:", error);
        if (typeof notify === 'function') notify("Erro crítico ao gerar Ordem de Embarque.", "error");
        btn.innerHTML = textoOriginal;
        btn.disabled = false;
    }
}
// Função para publicar a Ordem de Embarque no Mural (tela de transportadoras) e criar a Viagem Executável
window.publicarOE = async function(id_doc) {
    if(!confirm(`Deseja publicar a O.E. ${id_doc} no mural de transportadoras? O frete ficará visível para captação imediata.`)) return;
    
    // 1. Busca todos os dados do Rascunho da O.E. (Inbound ou Outbound)
    let colecaoOrigem = window.roteirizadorModo === 'INBOUND' ? 'ordens_embarque_inbound' : 'ordens_embarque_outbound';
    let oeRef = db.collection(colecaoOrigem).doc(id_doc);
    let snapshot = await oeRef.get();
    
    if(!snapshot.exists) {
        // Fallback caso o Planejador esteja visualizando a tabela unificada
        colecaoOrigem = 'ordens_embarque_inbound';
        oeRef = db.collection(colecaoOrigem).doc(id_doc);
        snapshot = await oeRef.get();
        if(!snapshot.exists) {
            colecaoOrigem = 'ordens_embarque_outbound';
            oeRef = db.collection(colecaoOrigem).doc(id_doc);
            snapshot = await oeRef.get();
        }
    }
    
    if(!snapshot.exists) { notify("Erro: O.E. não encontrada nas bases.", "error"); return; }
    
    const dadosOE = snapshot.data();

    // 2. Constrói o "Clone Executável" para a coleção Viagens
    const payloadViagem = {
        oe: id_doc,
        id_oe_origem: id_doc,
        tipoOperacao: dadosOE.tipoOperacao || 'INBOUND',
        statusTracking: 'OE DISPONÍVEL', // Gatilho para aparecer no Mural B2B
        pedidosVinculados: dadosOE.pedidosVinculados || [],
        pesoTotal: dadosOE.pesoTotal,
        veiculoSugerido: dadosOE.veiculoSugerido,
        valorTotalStr: dadosOE.valorTotalStr,
        paradas: dadosOE.paradas || [],
        dataCriacaoViagem: new Date().toISOString(),
        criadoPor: CURRENT_USER.name,
        transportadora: "",
        transportadoraCNPJ: "",
        historico: [{
            data: new Date().toISOString(),
            usuario: CURRENT_USER.name,
            evento: `Viagem disponibilizada no mercado de fretes (Base: ${id_doc}).`
        }]
    };

    try {
        // 3. Insere na base oficial de Viagens (Gera um ID único de viagem ou usa o mesmo ID da OE)
        await db.collection('viagens').doc(id_doc).set(payloadViagem);

        // 4. Atualiza o Rascunho de Planejamento como Publicado
        await oeRef.update({ 
            status: 'PUBLICADA (NO MURAL)',
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: new Date().toISOString(),
                usuario: CURRENT_USER.name,
                evento: 'O.E. publicada e espelhada para a malha de Viagens (Transporte).'
            })
        });
        
        notify("OE publicada e espelhada no Mural B2B com sucesso!", "success");
        renderOrdensEmbarque(document.getElementById('workspace'));
        
        setTimeout(() => window.abrirModalWhatsAppTransp(id_doc), 500);
        
    } catch(e) {
        console.error("Erro na ponte OE -> Viagem:", e);
        notify("Falha ao disponibilizar o frete no mercado.", "error");
    }
}

window.abrirModalWhatsAppTransp = async function(id_doc) {
    const modalId = 'modal-whatsapp-transp';
    let modal = document.getElementById(modalId);
    if (!modal) {
        modal = document.createElement('div');
        modal.id = modalId;
        modal.style.cssText = "position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.85); z-index:10000; display:flex; justify-content:center; align-items:center;";
        document.body.appendChild(modal);
    }
    
    modal.innerHTML = `
        <div class="card" style="width:90%; max-width:500px; background:#1A1D21; border-color:#25D366; padding:20px; border-radius:8px; display:flex; flex-direction:column; max-height:85vh;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #333; padding-bottom:15px; margin-bottom:15px;">
                <h3 style="color:#25D366; margin:0;"><i class="fa-brands fa-whatsapp"></i> Notificar Transportadoras</h3>
                <button onclick="document.getElementById('${modalId}').remove()" style="background:none; border:none; color:white; font-size:1.5rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <p style="color:#aaa; font-size:0.85rem; margin-bottom:15px;">A O.E. <strong>${id_doc}</strong> foi publicada. Clique na transportadora para enviar a notificação via WhatsApp.</p>
            <div id="lista-transp-whatsapp" style="overflow-y:auto; flex:1; padding-right:5px; margin-bottom:15px;">
                <div style="text-align:center; color:#888;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando transportadoras...</div>
            </div>
        </div>
    `;

    try {
        const transps = await StorageManager.getTransportadoras();
        let htmlList = '';
        transps.forEach(t => {
            let telefone = '';
            let nomeContato = '';
            if (t.contatos && t.contatos.length > 0 && t.contatos[0].tel) { telefone = t.contatos[0].tel; nomeContato = t.contatos[0].nome; } 
            else if (t.contatoTel) { telefone = t.contatoTel; nomeContato = t.contatoNome || ''; }
            
            if (telefone) {
                let telRaw = telefone.replace(/\D/g, '');
                if (telRaw.length === 10 || telRaw.length === 11) telRaw = '55' + telRaw;
                let msg = encodeURIComponent(`Olá ${nomeContato}, a Eletra Energy acaba de publicar a Ordem de Embarque *${id_doc}* no Mural. Acesse o EletraLog para enviar a sua proposta!`);
                let zapLink = `https://wa.me/${telRaw}?text=${msg}`;
                htmlList += `
                    <a href="${zapLink}" target="_blank" style="text-decoration:none; display:flex; justify-content:space-between; align-items:center; background:#111; padding:10px; border:1px solid #333; border-radius:4px; margin-bottom:8px; cursor:pointer; transition: background 0.2s;" onmouseover="this.style.background='#222'" onmouseout="this.style.background='#111'">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <i class="fa-brands fa-whatsapp" style="color:#25D366; font-size:1.5rem;"></i>
                            <div>
                                <strong style="color:var(--eletra-aqua); font-size:0.9rem;">${t.razao}</strong><br>
                                <span style="font-size:0.75rem; color:#888;">${nomeContato} - ${telefone}</span>
                            </div>
                        </div>
                        <i class="fa-solid fa-arrow-up-right-from-square" style="color:#aaa; font-size:0.8rem;"></i>
                    </a>`;
            }
        });
        document.getElementById('lista-transp-whatsapp').innerHTML = htmlList || '<p style="color:#888; text-align:center;">Nenhuma transportadora com número de WhatsApp cadastrado.</p>';
    } catch(e) { document.getElementById('lista-transp-whatsapp').innerHTML = '<p style="color:#FF3131;">Erro ao carregar lista.</p>'; }
}

// Cancelar a OE (Mata a OE e devolve os pedidos para o Roteirizador)
window.cancelarOE = async function(id_doc) {
    if(!confirm(`ATENÇÃO: Deseja cancelar a O.E. ${id_doc}?\n\nOs pedidos vinculados a ela voltarão para a tela do Roteirizador.`)) return;

    try {
        const snapshot = await db.collection('ordens_embarque_inbound').doc(id_doc).get();
        const oe = snapshot.data();

        // 1. Devolve os pedidos para a fila de planejamento
        if (oe && oe.pedidosInbound && oe.pedidosInbound.length > 0) {
            for (let pedidoId of oe.pedidosInbound) {
                await StorageManager.updatePedidoInbound(pedidoId, {
                    status: 'VALIDADO (PRONTO P/ ROTEIRIZAR)',
                    oeVinculada: null,
                    historico: firebase.firestore.FieldValue.arrayUnion({
                        data: new Date().toISOString(),
                        usuario: CURRENT_USER.name,
                        evento: `Ordem de Embarque Cancelada. Carga devolvida para a fila de Roteirização.`
                    })
                });
            }
        }

        // 2. Muda o status da OE para morta
        await db.collection('ordens_embarque_inbound').doc(id_doc).update({
            status: 'CANCELADA',
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: new Date().toISOString(),
                usuario: CURRENT_USER.name,
                evento: 'O.E. Cancelada pelo Planejador. Cargas devolvidas à fila.'
            })
        });

        notify("Ordem de embarque cancelada.", "success");
        renderOrdensEmbarque(document.getElementById('workspace'));

    } catch(e) {
        console.error("Erro ao cancelar OE:", e);
        notify("Erro ao cancelar O.E.", "error");
    }
}
window.addTripStop = function() {
    const container = document.getElementById('trip-stops-container');
    const count = container.querySelectorAll('.trip-stop-row').length;
    const div = document.createElement('div');
    div.className = 'trip-stop-row';
    div.style.cssText = "display:flex; gap:10px; align-items:center; margin-bottom:10px;";
    div.innerHTML = `
        <span style="color:var(--eletra-orange); font-weight:bold;">${(count + 1).toString().padStart(2, '0')}.</span>
        <input type="text" list="geo-clientes-list" class="trip-cliente-input" placeholder="Buscar Cliente Cadastrado..." style="flex:1; padding:8px; background:#0B0E11; border:1px solid #333; color:white; border-radius:4px;">
    `;
    container.appendChild(div);
}

// Helper: Tenta pegar a Lng/Lat do BD; se não tiver, busca na hora (Fallback)
async function getGeoForTrip(cidadeUF, clienteFullString) {
    if (clienteFullString && window.clientesCacheEdit) {
        const cnpjMatch = clienteFullString.match(/[\d\.\-\/]+/);
        const termoBusca = cnpjMatch ? cnpjMatch[0] : clienteFullString.toLowerCase();
        const cli = window.clientesCacheEdit.find(c => 
            (c.razaoSocial && c.razaoSocial.toLowerCase().includes(termoBusca)) || 
            (c.cnpj && c.cnpj.includes(termoBusca))
        );
        if (cli && cli.lat && cli.lng) {
            return { lat: cli.lat, lon: cli.lng };
        }
    }
    // Sem fallback. Se não tiver na base consolidada, retorna nulo para obrigar o cadastro.
    return null;
}

window.calcularMatrizRota = async function() {
    const dataColeta = document.getElementById('trip-date').value;
    const horaColeta = document.getElementById('trip-time').value;
    
    const inputsDestino = document.querySelectorAll('.trip-cliente-input');
    let rotasCidades = [];
    
    inputsDestino.forEach(input => {
        if(input.value.trim()) rotasCidades.push(input.value.trim());
    });

    if(rotasCidades.length === 0) { notify("Insira pelo menos um destino logístico.", "error"); return; }

    notify("Gerando malha roteirizada. Aguarde...", "info");

    let coords = [];
    // Origem Padrão: Eusébio/CE
    let coordOrigem = await getGeoForTrip('Eusébio / CE', null);
    if(coordOrigem) coords.push(`${coordOrigem.lon},${coordOrigem.lat}`);
    
    // Destinos
    for(let cliString of rotasCidades) {
        // Extrai a parte da cidade para o Fallback se precisar
        let cidadeAlvo = cliString.includes('|') ? cliString.split('|')[1].trim() : cliString; 
        let coordDest = await getGeoForTrip(cidadeAlvo, cliString);
        if(coordDest) coords.push(`${coordDest.lon},${coordDest.lat}`);
    }

    if(coords.length < 2) {
        notify("Erro ao processar as coordenadas. Verifique a aba de Geolocalização.", "error");
        return;
    }

    let distanciaTotalKm = await getRouteDistanceKm(coords);
    if(distanciaTotalKm === null) {
        notify("Não foi possível traçar rota rodoviária entre estes pontos.", "error");
        return;
    }

    // Fórmula: 500 km rodados por dia + Tolerância de 1 dia de coleta
    let diasDeslocamento = Math.ceil(distanciaTotalKm / 500);
    let tempoBase = distanciaTotalKm > 1000 ? 1 : 0.5;
    // Acrescenta 0.2 dias (aprox 5h) por parada adicional de descarga
    let tempoParadas = (rotasCidades.length - 1) * 0.2; 
    
    let leadTimeFinal = Math.ceil(diasDeslocamento + tempoBase + tempoParadas);

    // Calcula o ETA (Data Prevista de Chegada)
    let dataEta = new Date(`${dataColeta}T${horaColeta}:00`);
    dataEta.setDate(dataEta.getDate() + leadTimeFinal);

    document.getElementById('res-trip-km').innerText = `${distanciaTotalKm} km`;
    document.getElementById('res-trip-dias').innerText = `${leadTimeFinal} Dias`;
    document.getElementById('res-trip-eta').innerText = dataEta.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

    document.getElementById('trip-resultado').style.display = 'block';
    notify("Trip Plan calculado com sucesso!", "success");
    
    // Salva dados na memória para virar O.E.
    window.lastTripPlan = {
        distanciaTotalKm, leadTimeFinal, eta: dataEta.toISOString(), rotasCidades, dataColeta
    };
}
// Função para transformar o Trip Plan atual em uma Ordem de Embarque no módulo de Expedição
window.transformarEmOE = function() {
    if (!window.lastTripPlan) {
        if (typeof notify === 'function') notify("Calcule a matriz de rotas primeiro.", "error");
        else alert("Calcule a matriz de rotas primeiro.");
        return;
    }
    window.dadosTransferenciaOE = window.lastTripPlan;
    if (typeof loadPage === 'function') {
        loadPage('Ordens de embarque', 'PLANEJAMENTO');
    }
    setTimeout(() => {
        if (typeof notify === 'function') notify("Rota transferida! Finalize a criação da O.E.", "info");
        console.log("Dados prontos para a tela de O.E:", window.dadosTransferenciaOE);
    }, 500);
}

window.getRouteDistanceKmReal = async function(coords) {
    if (!coords || coords.length < 2) return null;
    const routeString = coords.join(';');
    try {
        let osrmRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${routeString}?overview=false&alternatives=false&steps=false`);
        let routeData = await osrmRes.json();
        if(routeData.routes && routeData.routes.length > 0) {
            return Number((routeData.routes[0].distance / 1000).toFixed(2));
        }
    } catch (e) {
        console.error("Erro OSRM Ticket:", e);
    }
    return null;
}

/* BOTAO ORDENS DE EMBARQUE */
window.renderOrdensEmbarque = async function(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando Ordens de Embarque...</div>';
    try {
        // Busca de ambas as coleções (Inbound e Outbound)
        const snapIn = await db.collection('ordens_embarque_inbound').get();
        const snapOut = await db.collection('ordens_embarque_outbound').get();
        
        let oesTotais = [
            ...snapIn.docs.map(doc => ({ id_doc: doc.id, colecao: 'ordens_embarque_inbound', ...doc.data() })),
            ...snapOut.docs.map(doc => ({ id_doc: doc.id, colecao: 'ordens_embarque_outbound', ...doc.data() }))
        ];
        
        // O Planejador só vê o que ainda não foi alocado/iniciado
        let oesAtivas = oesTotais.filter(v => ['AGUARDANDO PUBLICAÇÃO', 'PUBLICADA (NO MURAL)', 'AGUARDANDO ALOCAÇÃO'].includes(v.status));
        
        let htmlRows = oesAtivas.sort((a,b) => new Date(b.dataCriacao) - new Date(a.dataCriacao)).map(v => {
            let qtdParadas = v.paradas ? v.paradas.length : 0;
            let corFluxo = v.tipoOperacao === 'OUTBOUND' ? 'var(--eletra-orange)' : 'var(--eletra-aqua)';
            
            // Lógica de Botões baseada no Status
            let btnPublicar = '';
            let btnEditar = '';
            let btnAlocar = '';
            let btnCancelar = `<button class="mark-btn btn-cancelar-oe" data-id="${v.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px; margin-left:5px;" title="Cancelar OE"><i class="fa-solid fa-ban"></i></button>`;
            
            if (v.status === 'AGUARDANDO PUBLICAÇÃO') {
                btnPublicar = `<button class="mark-btn btn-publicar-oe" data-id="${v.id_doc}" data-colecao="${v.colecao}" style="border-color:#39FF14; color:#39FF14; padding:4px 8px; margin-right:5px;"><i class="fa-solid fa-bullhorn"></i> Publicar no Mural</button>`;
                btnEditar = `<button class="mark-btn btn-editar-oe" data-id="${v.id_doc}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px;" title="Editar Paradas"><i class="fa-solid fa-pen"></i></button>`;
            } else if (v.status === 'PUBLICADA (NO MURAL)' || v.status === 'AGUARDANDO ALOCAÇÃO') {
                let qtdInteressados = v.interessados ? v.interessados.length : 0;
                let badgeInt = qtdInteressados > 0 ? `<span style="background:#FF3131; color:white; border-radius:50%; padding:2px 6px; font-size:0.6rem; margin-left:5px;">${qtdInteressados}</span>` : '';
                btnAlocar = `<button class="mark-btn apply btn-alocar-oe" data-id="${v.id_doc}" data-colecao="${v.colecao}" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua); padding:4px 8px;"><i class="fa-solid fa-gavel"></i> Painel de Alocação ${badgeInt}</button>`;
            }
            
            let btnAcoes = `<div style="display:flex; justify-content:flex-end;">${btnPublicar}${btnAlocar}${btnEditar}${btnCancelar}</div>`;
            let corStatus = '#aaa';
            if(v.status === 'AGUARDANDO PUBLICAÇÃO') corStatus = '#888';
            if(v.status === 'PUBLICADA (NO MURAL)') corStatus = '#00D4FF';
            if(v.status === 'AGUARDANDO ALOCAÇÃO') corStatus = '#39FF14';
            
            return `
            <tr style="border-bottom:1px solid #333; background: var(--bg-asfalto); cursor:pointer;" class="row-hover row-oe-toggle" data-target="detalhe-${v.id_doc}">
                <td style="padding:10px;">
                    <span style="font-size:0.65rem; font-weight:bold; color:${corFluxo}; border:1px solid ${corFluxo}; padding:2px 4px; border-radius:3px;">${v.tipoOperacao}</span><br>
                    <strong style="color:white; font-size:0.9rem;">${v.id_doc}</strong>
                    <br><span style="font-size:0.65rem; color:#888;">Por: ${v.criadoPor} | ${new Date(v.dataCriacao).toLocaleDateString('pt-BR')}</span>
                </td>
                <td>
                    <span style="color:#aaa;">${qtdParadas} Ponto(s) Logístico(s)</span>
                    <br><span style="font-size:0.7rem; color:#888;">${v.veiculoSugerido} | ${v.pesoTotal}kg</span>
                </td>
                <td><span style="border:1px solid ${corStatus}; color:${corStatus}; padding:3px 8px; border-radius:4px; font-size:0.7rem; font-weight:bold;">${v.status}</span></td>
                <td style="text-align:right;">${btnAcoes}</td>
            </tr>
            <tr id="detalhe-${v.id_doc}" style="display:none; background:rgba(0,0,0,0.2);">
                <td colspan="4" style="padding:15px; border-bottom:1px solid #333;">
                    <h5 style="color:var(--eletra-orange); margin-bottom:10px;"><i class="fa-solid fa-map-location-dot"></i> Roteiro de Entregas/Coletas</h5>
                    <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px;">
                        ${(v.paradas || []).map((p, i) => `
                            <div style="padding: 10px; border: 1px dashed #444; border-radius: 4px; background: rgba(255,255,255,0.02);">
                                <strong style="color:var(--eletra-aqua); font-size: 0.85rem;">${i+1}º Ponto:</strong> <span style="color: white; font-size: 0.85rem;">${p.cliente || p.clienteNome || 'Cliente'}</span> <br>
                                <span style="font-size:0.7rem; color:#aaa;">${p.cidade || p.entregaCidadeUF || ''}/${p.estado || ''} | ${p.endereco || p.destinoLocal || '-'}</span>
                            </div>
                        `).join('')}
                    </div>
                </td>
            </tr>`;
        }).join('');
        
        const template = document.getElementById('tpl-ordens-embarque');
        if (!template) {
            container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-ordens-embarque não encontrado.</div>';
            return;
        }

        container.innerHTML = '';
        const clone = template.content.cloneNode(true);

        const tbody = clone.getElementById('tbody-ordens-embarque');
        if (tbody) tbody.innerHTML = htmlRows || '<tr><td colspan="4" style="text-align:center; padding:20px; color:#888;">Nenhuma OE ativa no planejamento.</td></tr>';

        const wrapper = document.createElement('div');
        wrapper.appendChild(clone);

        // Event delegation
        wrapper.addEventListener('click', function(e) {
            const accToggle = e.target.closest('.row-oe-toggle');
            if (accToggle && !e.target.closest('.mark-btn')) {
                const targetId = accToggle.getAttribute('data-target');
                const el = document.getElementById(targetId);
                if (el) el.style.display = el.style.display === 'none' ? 'table-row' : 'none';
            }

            const btnCancelar = e.target.closest('.btn-cancelar-oe');
            if (btnCancelar) {
                window.cancelarOE(btnCancelar.getAttribute('data-id'));
                return;
            }

            const btnPublicar = e.target.closest('.btn-publicar-oe');
            if (btnPublicar) {
                window.publicarOE(btnPublicar.getAttribute('data-id'));
                return;
            }

            const btnEditar = e.target.closest('.btn-editar-oe');
            if (btnEditar) {
                window.editarOE(btnEditar.getAttribute('data-id'));
                return;
            }

            const btnAlocar = e.target.closest('.btn-alocar-oe');
            if (btnAlocar) {
                window.abrirModalAlocacao(btnAlocar.getAttribute('data-id'), btnAlocar.getAttribute('data-colecao'));
                return;
            }

            if (e.target.closest('#btn-fechar-alocacao')) {
                document.getElementById('modal-alocacao').style.display = 'none';
                return;
            }

            const btnAlocarContrato = e.target.closest('.btn-alocar-contrato');
            if (btnAlocarContrato) {
                window.alocarTransportadora(
                    btnAlocarContrato.getAttribute('data-id-doc'),
                    btnAlocarContrato.getAttribute('data-colecao'),
                    btnAlocarContrato.getAttribute('data-cnpj'),
                    btnAlocarContrato.getAttribute('data-razao'),
                    'Direcionamento de Contrato',
                    0
                );
                return;
            }

            const btnAlocarSpot = e.target.closest('.btn-alocar-spot');
            if (btnAlocarSpot) {
                window.alocarTransportadora(
                    btnAlocarSpot.getAttribute('data-id-doc'),
                    btnAlocarSpot.getAttribute('data-colecao'),
                    btnAlocarSpot.getAttribute('data-cnpj'),
                    btnAlocarSpot.getAttribute('data-razao'),
                    btnAlocarSpot.getAttribute('data-veiculo'),
                    parseFloat(btnAlocarSpot.getAttribute('data-valor')),
                    btnAlocarSpot.getAttribute('data-id-interessado')
                );
                return;
            }
        });

        container.appendChild(wrapper);

    } catch (e) {
        console.error(e);
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro ao carregar Ordens de Embarque.</div>';
    }
}

// O CÉREBRO FINANCEIRO DE TAKE-OR-PAY
window.abrirModalAlocacao = async function(id_doc, colecao) {
    document.getElementById('modal-alocacao').style.display = 'flex';
    document.getElementById('aloc-oe-id').innerText = id_doc;
    document.getElementById('aloc-oe-colecao').value = colecao;
    
    // 1. Busca a O.E. exata
    const oeSnap = await db.collection(colecao).doc(id_doc).get();
    const oe = oeSnap.data();

    // 2. Busca todas as Transportadoras para achar os Contratos (Meta > 0)
    const transps = await StorageManager.getTransportadoras();
    // Simulação: Se o seu cadastro não tem 'metaFaturamento', assumimos uma meta fictícia para parceiros homologados para efeito visual.
    // O correto no seu cadastro de transportadora é adicionar um campo "Meta Mensal de Frete (R$)"
    let contratosAtivos = transps.map(t => {
        let meta = parseFloat(t.metaFaturamento || 0); 
        if(t.status === 'HOMOLOGADO' && meta === 0) meta = 80000; // Mock de R$ 80.000 para demonstração caso o campo não exista
        return { ...t, metaMensal: meta };
    }).filter(t => t.metaMensal > 0);

    // 3. Soma o faturamento do mês vigente na coleção 'viagens'
    const hoje = new Date();
    const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString();
    const viagensMesSnap = await db.collection('viagens').where('dataCriacaoViagem', '>=', inicioMes).get();
    
    let fatMensal = {};
    viagensMesSnap.forEach(doc => {
        let v = doc.data();
        let cnpj = String(v.transportadoraCNPJ || '').replace(/\D/g, '');
        if(!fatMensal[cnpj]) fatMensal[cnpj] = 0;
        fatMensal[cnpj] += parseFloat(v.custoPrevistoTotal || v.valorFechado || 0);
    });

    // 4. Renderiza a Seção de Contratos (Barra de Progresso)
    let htmlContratos = '';
    if (contratosAtivos.length > 0) {
        htmlContratos = contratosAtivos.sort((a,b) => {
            let pctA = (fatMensal[a.cnpj] || 0) / a.metaMensal;
            let pctB = (fatMensal[b.cnpj] || 0) / b.metaMensal;
            return pctA - pctB; // Quem faturou menos aparece primeiro (Prioridade de Alocação)
        }).map(c => {
            let realizado = fatMensal[c.cnpj] || 0;
            let percentual = Math.min((realizado / c.metaMensal) * 100, 100).toFixed(1);
            let corBarra = percentual < 50 ? '#FF3131' : (percentual < 90 ? '#FFB020' : '#39FF14');
            let avisoAlert = percentual < 50 ? '<span style="color:#FF3131; font-size:0.7rem; margin-left:10px;"><i class="fa-solid fa-triangle-exclamation"></i> Precisa de Carga!</span>' : '';

            return `
            <div style="background:#111418; padding:12px; border-radius:6px; border:1px solid #333;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <div>
                        <strong style="color:var(--eletra-orange); font-size:0.95rem;">${c.razao}</strong>
                        ${avisoAlert}
                        <div style="font-size:0.7rem; color:#888;">Garantia de Faturamento: R$ ${c.metaMensal.toLocaleString('pt-BR')}</div>
                    </div>
                    <button class="mark-btn btn-alocar-contrato" data-id-doc="${id_doc}" data-colecao="${colecao}" data-cnpj="${c.cnpj}" data-razao="${c.razao}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); font-size:0.75rem;">
                        ALOCAR (CONTRATO)
                    </button>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:#ccc; margin-bottom:3px;">
                    <span>Realizado no Mês: R$ ${realizado.toLocaleString('pt-BR', {minimumFractionDigits:2})}</span>
                    <span style="color:${corBarra}; font-weight:bold;">${percentual}%</span>
                </div>
                <div style="width:100%; background:#222; border-radius:4px; height:8px; overflow:hidden;">
                    <div style="width:${percentual}%; background:${corBarra}; height:100%;"></div>
                </div>
            </div>
            `;
        }).join('');
    } else {
        htmlContratos = '<div style="color:#666; font-size:0.8rem; font-style:italic;">Nenhuma transportadora com meta de faturamento definida no cadastro.</div>';
    }
    document.getElementById('lista-contratos').innerHTML = htmlContratos;

    // 5. Renderiza a Seção Spot (Interessados/Bids)
    let htmlSpot = '';
    if(oe.interessados && oe.interessados.length > 0) {
        // Separa quem apenas ofereceu veículo de quem deu um Lance financeiro (Bids)
        htmlSpot = oe.interessados.sort((a,b) => (a.valorLance || 999999) - (b.valorLance || 999999)).map(i => {
            let infoLance = i.valorLance ? `<span style="color:#39FF14; font-weight:bold; font-size:1rem;">R$ ${parseFloat(i.valorLance).toLocaleString('pt-BR', {minimumFractionDigits:2})}</span>` : '<span style="color:#00D4FF; font-size:0.8rem;">Apenas Veículo Ofertado</span>';
            
            // Badge visual de status do interessado
            let badgeStatus = '';
            if(i.status === 'RECUSADO') badgeStatus = `<span style="background:#FF3131; color:white; padding:2px 5px; border-radius:3px; font-size:0.65rem; margin-left:10px;">RECUSADO</span>`;
            if(i.status === 'VENCEDOR') badgeStatus = `<span style="background:#39FF14; color:black; font-weight:bold; padding:2px 5px; border-radius:3px; font-size:0.65rem; margin-left:10px;">VENCEDOR</span>`;

            let btnDisabled = i.status === 'RECUSADO' || i.status === 'VENCEDOR' ? 'display:none;' : '';

            return `
            <div style="background:#111418; padding:15px; border-radius:6px; border:1px solid #222; display:flex; justify-content:space-between; align-items:center; opacity: ${i.status === 'RECUSADO' ? '0.5' : '1'};">
                <div>
                    <strong style="color:white; font-size:0.95rem;">${i.nomeEmpresa || i.nome}</strong> ${badgeStatus}<br>
                    <span style="font-size:0.75rem; color:#aaa;">Veículo Oferecido: ${i.veiculo}</span><br>
                    <span style="font-size:0.65rem; color:#666;">Data da Oferta: ${new Date(i.data).toLocaleString('pt-BR')}</span>
                </div>
                <div style="text-align:right;">
                    <div style="margin-bottom:8px;">${infoLance}</div>
                    <button class="mark-btn apply btn-alocar-spot" data-id-doc="${id_doc}" data-colecao="${colecao}" data-cnpj="${i.cnpjVinculado || i.id}" data-razao="${i.nomeEmpresa || i.nome}" data-veiculo="${i.veiculo}" data-valor="${i.valorLance || 0}" data-id-interessado="${i.id}" style="border-color:#39FF14; color:#39FF14; font-size:0.75rem; ${btnDisabled}">
                        <i class="fa-solid fa-check-double"></i> ALOCAR LANCE
                    </button>
                </div>
            </div>
            `;
        }).join('');
    } else {
        htmlSpot = '<div style="color:#666; font-size:0.8rem; font-style:italic;">Nenhuma oferta Spot submetida para esta carga no Mural B2B ainda.</div>';
    }
    
    document.getElementById('lista-interessados').innerHTML = htmlSpot;
}

// A CASCATA DE ALOCAÇÃO E RECUSA (O FECHAMENTO DO NEGÓCIO)
window.alocarTransportadora = async function(id_oe_doc, colecao, transpCNPJ, transpNome, veiculo, valorSpot, idInteressadoSpot = null) {
    if(!confirm(`Bater o martelo e alocar definitivamente a carga para: ${transpNome}?\n\nTodos os outros interessados serão notificados da recusa e o Dossiê de Adjudicação será gerado.`)) return;

    try {
        const oeRef = db.collection(colecao).doc(id_oe_doc);
        const oeSnap = await oeRef.get();
        let oe = oeSnap.data();

        // -------------------------------------------------------------
        // INJEÇÃO DA REGRA DE NEGÓCIO: DEADLINE DE COMPARECIMENTO (36h)
        // -------------------------------------------------------------
        const dataAlocacao = new Date();
        const deadline36h = new Date(dataAlocacao.getTime() + (36 * 60 * 60 * 1000));
        const dataAlocacaoISO = dataAlocacao.toISOString();
        const deadlineISO = deadline36h.toISOString();

        // 1. A Cascata de Recusa no Array de Interessados
        let interessadosAtualizados = [];
        if (oe.interessados) {
            interessadosAtualizados = oe.interessados.map(int => {
                if (int.id === idInteressadoSpot) {
                    int.status = 'VENCEDOR';
                } else {
                    int.status = 'RECUSADO';
                    if (typeof window.dispatchSmartNotification === 'function') {
                        window.dispatchSmartNotification(`O Bid para a OE ${id_oe_doc} foi encerrado e a sua oferta não foi a vencedora. Obrigado pela participação!`, 'BID_MURAL', 'PERDA', int.id);
                    }
                }
                return int;
            });
        }

        // 2. Atualiza o Rascunho da Ordem de Embarque (Com Deadline)
        await oeRef.update({
            status: 'ALOCADA',
            interessados: interessadosAtualizados,
            transportadoraAlocada: { 
                cnpj: transpCNPJ, 
                nome: transpNome, 
                veiculoDefinitivo: veiculo, 
                valorAcordado: valorSpot,
                dataAlocacao: dataAlocacaoISO,
                deadlineComparecimento: deadlineISO
            },
            historico: firebase.firestore.FieldValue.arrayUnion({
                data: dataAlocacaoISO,
                usuario: window.CURRENT_USER.name,
                evento: `Frete alocado oficialmente para ${transpNome}. Modalidade: ${valorSpot > 0 ? 'SPOT (R$ '+valorSpot+')' : 'CONTRATO'}. Deadline de Operação: ${deadline36h.toLocaleString('pt-BR')}`
            })
        });

        // 3. Atualiza a "Viagem Executável" (O espelho da Torre de Controlo)
        const viagemRef = db.collection('viagens').doc(id_oe_doc);
        const viagemSnap = await viagemRef.get();
        if (viagemSnap.exists) {
            await viagemRef.update({
                statusTracking: 'AGUARDANDO INÍCIO',
                transportadora: transpNome,
                transportadoraCNPJ: transpCNPJ,
                veiculo: veiculo,
                valorFechado: valorSpot,
                deadlineComparecimento: deadlineISO,
                historico: firebase.firestore.FieldValue.arrayUnion({
                    data: dataAlocacaoISO,
                    usuario: window.CURRENT_USER.name,
                    evento: `Transportadora associada à Viagem. Deadline de comparecimento cravado em 36h.`
                })
            });
        }

        // 4. Notifica o Vencedor
        if (idInteressadoSpot && typeof window.dispatchSmartNotification === 'function') {
            window.dispatchSmartNotification(`PARABÉNS! O seu frete para a OE ${id_oe_doc} foi aprovado. Compareça até ${deadline36h.toLocaleString('pt-BR')}!`, 'GERAL', 'BID_VENCEDOR', idInteressadoSpot);
        }

        notify(`Carga alocada com sucesso! A gerar Dossiê PDF...`, "success");
        
        // 5. GERA O DOSSIÊ DE ADJUDICAÇÃO
        window.gerarDossieAdjudicacaoPDF(oe, id_oe_doc, transpCNPJ, transpNome, veiculo, valorSpot, dataAlocacao, deadline36h);

        document.getElementById('modal-alocacao').style.display = 'none';
        renderOrdensEmbarque(document.getElementById('workspace'));

    } catch (error) {
        console.error("Erro ao alocar:", error);
        notify("Falha crítica ao gravar alocação.", "error");
    }
}

// MOTOR DE EXTRAÇÃO DE DOSSIÊ DE FRETE (PDF VIA NAVEGADOR)
window.gerarDossieAdjudicacaoPDF = function(oe, id_oe_doc, transpCNPJ, transpNome, veiculo, valorSpot, dataAlocacao, deadline36h) {
    const modalidade = valorSpot > 0 ? 'MERCADO SPOT / BID' : 'DIRECIONAMENTO POR CONTRATO';
    const valorFormatado = valorSpot > 0 ? `R$ ${parseFloat(valorSpot).toLocaleString('pt-BR', {minimumFractionDigits: 2})}` : 'Conforme Tabela de Frete (Take-or-pay)';
    
    // Formatação das Paradas para o Relatório
    let paradasHtml = '';
    if (oe.paradas && oe.paradas.length > 0) {
        paradasHtml = oe.paradas.map((p, idx) => `
            <tr>
                <td style="border: 1px solid #ccc; padding: 6px;">${idx + 1}</td>
                <td style="border: 1px solid #ccc; padding: 6px;">${p.cliente || 'N/A'}</td>
                <td style="border: 1px solid #ccc; padding: 6px;">${p.cidade || ''}/${p.estado || ''}</td>
                <td style="border: 1px solid #ccc; padding: 6px;">${p.otdAbonado ? 'SIM (Abonado)' : 'NÃO'}</td>
            </tr>
        `).join('');
    }

    const htmlDossie = `
        <html>
            <head>
                <title>Dossiê de Adjudicação - ${id_oe_doc}</title>
                <style>
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; line-height: 1.6; padding: 30px; }
                    h1 { color: #005A9C; border-bottom: 2px solid #005A9C; padding-bottom: 10px; }
                    .section { margin-bottom: 25px; }
                    .section-title { font-weight: bold; background: #eee; padding: 8px; border-left: 4px solid #FF8200; margin-bottom: 10px; }
                    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 0.9rem; }
                    th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
                    th { background-color: #f5f5f5; }
                    .footer { margin-top: 50px; text-align: center; font-size: 0.8rem; color: #777; border-top: 1px solid #ddd; padding-top: 10px; }
                    .highlight { color: #D32F2F; font-weight: bold; }
                </style>
            </head>
            <body>
                <h1>Termo de Adjudicação de Frete</h1>
                <p>Documento gerado automaticamente pelo Sistema EletraLog (TMS) como comprovação de contratação de serviços de transporte.</p>

                <div class="section">
                    <div class="section-title">1. Dados da Ordem de Embarque</div>
                    <p><strong>Referência (O.E.):</strong> ${id_oe_doc}</p>
                    <p><strong>Tipo de Operação:</strong> ${oe.tipoOperacao || 'OUTBOUND'}</p>
                    <p><strong>Peso Total da Carga:</strong> ${oe.pesoTotal || 0} Kg</p>
                    <p><strong>Valor Estimado da Carga:</strong> ${oe.valorTotalStr || 'R$ 0,00'}</p>
                    <p><strong>Distância Calculada (OSRM):</strong> ${oe.distanciaKm || 0} km</p>
                </div>

                <div class="section">
                    <div class="section-title">2. Condições da Adjudicação (O "Martelo")</div>
                    <p><strong>Transportadora Vencedora:</strong> ${transpNome} (CNPJ: ${transpCNPJ})</p>
                    <p><strong>Veículo Confirmado:</strong> ${veiculo}</p>
                    <p><strong>Modalidade de Contratação:</strong> ${modalidade}</p>
                    <p><strong>Valor Acordado do Frete:</strong> ${valorFormatado}</p>
                    <p><strong>Data da Alocação:</strong> ${dataAlocacao.toLocaleString('pt-BR')}</p>
                    <p><strong>Deadline de Comparecimento Físico (36h):</strong> <span class="highlight">${deadline36h.toLocaleString('pt-BR')}</span></p>
                </div>

                <div class="section">
                    <div class="section-title">3. Escopo Geográfico (Pontos de Parada)</div>
                    <table>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Parceiro/Local</th>
                                <th>Cidade/UF</th>
                                <th>SLA Waiver (OTD Perdoado)</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${paradasHtml}
                        </tbody>
                    </table>
                </div>

                <div class="footer">
                    Este documento é um registro eletrônico imutável validado pelo utilizador <strong>${window.CURRENT_USER.name}</strong>.<br>
                    Eletra Energy Solutions - Operações Logísticas
                </div>
            </body>
        </html>
    `;

    // Utiliza a arquitetura nativa do navegador para imprimir em PDF sem precisar de bibliotecas pesadas de terceiros
    const win = window.open('', '_blank');
    if (win) {
        win.document.write(htmlDossie);
        win.document.close();
        setTimeout(() => { win.print(); }, 800);
    } else {
        notify("O seu navegador bloqueou o pop-up do PDF. Por favor, permita pop-ups para este site.", "warning");
    }
}

window.editarOE = async function(id_doc) {
    // Busca o rascunho da OE diretamente da coleção correta!
    const snapshot = await db.collection('ordens_embarque_inbound').doc(id_doc).get();
    if (!snapshot.exists) {
        notify("Ordem de embarque não encontrada.", "error");
        return;
    }
    const v = snapshot.data();
    v.id_doc = snapshot.id;
    document.getElementById('mv-id-doc').value = v.id_doc;
    // Esconde a parte de transporte que é inútil no Planejamento
    const transpInput = document.getElementById('mv-transp');
    if (transpInput && transpInput.parentElement && transpInput.parentElement.parentElement) {
        transpInput.parentElement.parentElement.style.display = 'none'; 
    }
    document.getElementById('container-paradas').style.pointerEvents = 'auto';
    document.getElementById('container-paradas').style.opacity = '1';
    document.getElementById('container-paradas').innerHTML = '';
    contadorParadas = 0;
    if (v.paradas && v.paradas.length > 0) {
        v.paradas.forEach(p => {
            adicionarNovaParadaUI();
            const idParada = `parada-${contadorParadas}`;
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
                    if(lastRow.querySelector('.inp-nf')) lastRow.querySelector('.inp-nf').value = c.nf || '';
                    if(lastRow.querySelector('.inp-ped')) lastRow.querySelector('.inp-ped').value = c.ped || '';
                    if(lastRow.querySelector('.inp-qtd')) lastRow.querySelector('.inp-qtd').value = c.qtd || '';
                    if(lastRow.querySelector('.inp-valor')) lastRow.querySelector('.inp-valor').value = c.valor || '';
                });
            } else { adicionarNFUI(idParada); }
        });
    } else { adicionarNovaParadaUI(); }
    // Cria uma variável de "Contexto" para o app.js saber de onde essa edição veio
    window.contextoEdicaoAtual = 'ordens_embarque_inbound';
    document.getElementById('modal-viagem-backdrop').style.display = 'block';
    document.getElementById('modal-nova-viagem').style.display = 'flex';
}

window.novaOE = function() {
    abrirModalNovaViagem();
    const transpInput = document.getElementById('mv-transp');
    if(transpInput && transpInput.parentElement) transpInput.parentElement.style.display = 'none';
    const placaInput = document.getElementById('mv-placa');
    if(placaInput && placaInput.parentElement) placaInput.parentElement.style.display = 'none';
    const motInput = document.getElementById('mv-motorista');
    if(motInput && motInput.parentElement) motInput.parentElement.style.display = 'none';
}

window.adicionarDestinoCarga = function() {
    let docs = [];
    let alertaNF = false;
    document.querySelectorAll('.nf-row').forEach(r => {
        let nf = r.querySelector('.nf-num').value.trim();
        if(!nf) alertaNF = true;
        docs.push({
            po: r.querySelector('.nf-po').value.trim(),
            nf: nf || 'PENDENTE',
            valor: r.querySelector('.nf-valor').value,
            peso: parseFloat(r.querySelector('.nf-peso').value) || 0,
            paletes: parseInt(r.querySelector('.nf-paletes').value) || 0
        });
    });
    if(alertaNF) notify("Aviso: Há itens sem NF. A OE não avançará até o preenchimento.", "warning");
    window.outboundCurrentItems.push({
        cliente: document.getElementById('out-cliente').value,
        cidade: document.getElementById('out-cidade').value,
        documentos: docs
    });
    atualizarTabelaItensOutbound();
}

window.atualizarTabelaItensOutbound = function() {
    let tbody = document.getElementById('tbody-out-itens');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    if(window.outboundCurrentItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Nenhum destino adicionado à carga ainda.</td></tr>';
        return;
    }

    window.outboundCurrentItems.forEach((dest, index) => {
        let qtdDocs = dest.documentos ? dest.documentos.length : 1;
        let totalPeso = dest.documentos ? dest.documentos.reduce((acc, curr) => acc + curr.peso, 0) : (parseFloat(dest.peso) || 0);
        let totalPaletes = dest.documentos ? dest.documentos.reduce((acc, curr) => acc + curr.paletes, 0) : (parseInt(dest.volume) || 0);
        
        tbody.innerHTML += `
            <tr>
                <td style="font-weight:bold; color:var(--eletra-aqua);">${dest.cliente || 'Sem Nome'}</td>
                <td>${dest.cidade || 'N/A'}</td>
                <td>${qtdDocs} doc(s)</td>
                <td>${parseFloat(totalPeso).toFixed(2)} Kg / ${totalPaletes} Plt</td>
                <td><button onclick="window.outboundCurrentItems.splice(${index}, 1); atualizarTabelaItensOutbound()" style="background:none; border:none; color:#FF3131; cursor:pointer;"><i class="fa-solid fa-trash"></i></button></td>
            </tr>
        `;
    });
}

window.autoFillProduto = function(i, type) {
    let v = i.value.trim();
    if (!window.produtosBaseData || !window.produtosBaseData.length) return;
    let p = window.produtosBaseData.find(prod => prod[type === 'codigo' ? 'codigo' : 'descricao'] === v);
    if(p) {
        document.getElementById('p-cod').value = p.codigo || '';
        document.getElementById('p-desc').value = p.descricao || '';
        document.getElementById('p-cat').value = p.categoria || 'Outros';
        document.getElementById('p-ncm').value = p.ncm || '';
        document.getElementById('p-peso').value = p.pesoBrutoKg || p.pesoKg || '';
        document.getElementById('p-largura').value = p.larguraMm || '';
        document.getElementById('p-altura').value = p.alturaMm || '';
        document.getElementById('p-profundidade').value = p.profundidadeMm || '';
        document.getElementById('p-cubagem').value = p.cubagem || '';
    }
}

window.autoFillProdutoPedido = function(i) {
    let v = i.value.trim();
    if (!window.produtosBaseData || !window.produtosBaseData.length) return;
    let p = window.produtosBaseData.find(prod => prod.codigo === v || prod.descricao === v);
    if (!p) return;

    const pesoInput = document.getElementById('cp-peso');
    if (pesoInput) pesoInput.value = p.pesoBrutoKg || p.pesoKg || pesoInput.value || '';

    const dimC = document.getElementById('cp-dim-c');
    const dimL = document.getElementById('cp-dim-l');
    const dimA = document.getElementById('cp-dim-a');
    if (dimC && dimL && dimA && p.larguraMm && p.alturaMm && p.profundidadeMm) {
        dimC.value = (parseFloat(p.profundidadeMm) / 10).toFixed(1);
        dimL.value = (parseFloat(p.larguraMm) / 10).toFixed(1);
        dimA.value = (parseFloat(p.alturaMm) / 10).toFixed(1);
    }
}

window.produtosBaseData = [];
window.carregarDropdownProdutos = async function() {
    try {
        let snap = await db.collection('produtos').get();
        if (snap.empty) return;

        let dCodigo = document.getElementById('lista-produtos-codigo');
        let dDesc = document.getElementById('lista-produtos-desc');
        let htmlCodigo = '';
        let htmlDesc = '';
        window.produtosBaseData = [];

        snap.forEach(doc => {
            let p = doc.data();
            window.produtosBaseData.push(p);
            if(p.codigo) htmlCodigo += `<option value="${p.codigo}">${p.descricao || ''}</option>`;
            if(p.descricao) htmlDesc += `<option value="${p.descricao}">${p.codigo || ''}</option>`;
        });

        if(dCodigo) dCodigo.innerHTML = htmlCodigo;
        if(dDesc) dDesc.innerHTML = htmlDesc;
    } catch(e) {
        console.error("Erro autocomplete de produtos:", e);
    }
}

/* ==========================================================================
   MODAL DE CADASTRO RÁPIDO DE ITINERÁRIO (INVOCADO PELO ROTEIRIZADOR)
   ========================================================================== */
window.abrirCadastroRapidoItinerario = async function(entidadeNome) {
    let existing = document.getElementById('modal-fast-iti');
    if (existing) existing.remove();

    // 1. Busca todos os itinerários da base de dados para o Datalist
    let opcoesHtml = '';
    try {
        const itinerariosDB = await StorageManager.getItinerarios();
        window.fastItiCache = itinerariosDB; // Salva na memória para autocomplete instantâneo
        opcoesHtml = itinerariosDB.map(i => `<option value="${i.nomePonto}">`).join('');
    } catch(e) { console.warn("Erro ao buscar itinerários para o autocomplete", e); }

    const template = document.getElementById('tpl-modal-fast-iti');
    const clone = template.content.cloneNode(true);

    clone.getElementById('fast-iti-nome-entidade').innerText = entidadeNome;
    clone.getElementById('lista-fast-iti-nomes').innerHTML = opcoesHtml;
    clone.getElementById('fast-iti-nome').value = entidadeNome;
    clone.getElementById('fast-iti-original-nome').value = entidadeNome;

    const wrapper = clone.getElementById('modal-fast-iti');
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('#btn-cancel-fast-iti')) {
            document.getElementById('modal-fast-iti').remove();
        } else if (e.target.closest('#btn-geo-fast-iti')) {
            window.geolocalizarFastIti();
        } else if (e.target.closest('#btn-save-fast-iti')) {
            window.salvarFastIti(document.getElementById('fast-iti-original-nome').value);
        }
    });

    wrapper.addEventListener('input', function(e) {
        if (e.target.id === 'fast-iti-nome') {
            window.preencherCamposFastItiExistente(e.target.value);
        }
    });

    wrapper.addEventListener('focusout', function(e) {
        if (e.target.id === 'fast-iti-cep') {
            window.buscarCepFastIti();
        }
    });

    document.body.appendChild(wrapper);
}

// 2. Preenchimento Automático se usar Ponto Existente
window.preencherCamposFastItiExistente = function(valor) {
    if(!window.fastItiCache) return;
    const selecionado = window.fastItiCache.find(i => i.nomePonto.toLowerCase() === valor.toLowerCase().trim());
    if(selecionado) {
        document.getElementById('fast-iti-cep').value = selecionado.cep || '';
        if(selecionado.endereco) {
            const partes = selecionado.endereco.split(' - ');
            const ruaNum = partes[0].split(', ');
            document.getElementById('fast-iti-rua').value = ruaNum[0] || '';
            document.getElementById('fast-iti-num').value = ruaNum[1] || '';
            document.getElementById('fast-iti-bairro').value = partes[1] || '';
        }
        if(selecionado.cidadeUF) {
            const cidUf = selecionado.cidadeUF.split('/');
            document.getElementById('fast-iti-cid').value = cidUf[0] || '';
            document.getElementById('fast-iti-uf').value = cidUf[1] || '';
        }
        if(selecionado.lat && selecionado.lng) {
            document.getElementById('fast-iti-lat').value = selecionado.lat;
            document.getElementById('fast-iti-lng').value = selecionado.lng;
            const btnSave = document.getElementById('btn-save-fast-iti');
            btnSave.disabled = false;
            btnSave.style.opacity = '1';
            btnSave.style.cursor = 'pointer';
        }
    }
}

window.buscarCepFastIti = async function() {
    let cep = document.getElementById('fast-iti-cep').value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    try {
        let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        let data = await response.json();
        if (!data.erro) {
            document.getElementById('fast-iti-rua').value = data.logradouro || '';
            document.getElementById('fast-iti-bairro').value = data.bairro || '';
            document.getElementById('fast-iti-cid').value = data.localidade || '';
            document.getElementById('fast-iti-uf').value = data.uf || '';
            notify("CEP Encontrado!", "success");
        } else {
            notify("CEP não localizado.", "error");
        }
    } catch (e) { console.error(e); }
}

window.geolocalizarFastIti = async function() {
    const rua = document.getElementById('fast-iti-rua').value.trim();
    const num = document.getElementById('fast-iti-num').value.trim() || 'S/N';
    const cid = document.getElementById('fast-iti-cid').value.trim();
    const uf = document.getElementById('fast-iti-uf').value.trim();
    
    if (!rua || !cid || !uf) {
        notify("Rua, Cidade e UF são obrigatórios para mapeamento exato.", "error");
        return;
    }

    notify("Buscando coordenadas exatas por GPS...", "info");
    
    const queryCompleta = `${rua}, ${num}, ${cid}, ${uf}, Brasil`;

    try {
        let res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryCompleta)}&limit=1`, {
            headers: { 'Accept-Language': 'pt-BR' }
        });
        let data = await res.json();
        
        if (data && data.length > 0) {
            document.getElementById('fast-iti-lat').value = parseFloat(data[0].lat).toFixed(6);
            document.getElementById('fast-iti-lng').value = parseFloat(data[0].lon).toFixed(6);
            
            const btnSave = document.getElementById('btn-save-fast-iti');
            btnSave.disabled = false;
            btnSave.style.opacity = '1';
            btnSave.style.cursor = 'pointer';
            notify("Coordenadas exatas validadas com sucesso!", "success");
        } else {
            notify("A API não achou o endereço exato. Digite com mais precisão ou acesse o Mapa para pinar.", "error");
        }
    } catch(e) {
        console.error("Erro Fast GPS:", e);
        notify("Falha de comunicação com o satélite GPS.", "error");
    }
}

// 3. Salva preservando o link com a Razão Social ("entidadeOriginal")
window.salvarFastIti = async function(entidadeOriginal) {
    const nome = document.getElementById('fast-iti-nome').value.trim();
    const cep = document.getElementById('fast-iti-cep').value;
    const rua = document.getElementById('fast-iti-rua').value;
    const num = document.getElementById('fast-iti-num').value || 'S/N';
    const bairro = document.getElementById('fast-iti-bairro').value;
    const cid = document.getElementById('fast-iti-cid').value;
    const uf = document.getElementById('fast-iti-uf').value;
    const lat = parseFloat(document.getElementById('fast-iti-lat').value);
    const lng = parseFloat(document.getElementById('fast-iti-lng').value);

    if (!nome || !lat || !lng) {
        notify("Valide as coordenadas e o nome do ponto antes de salvar.", "error");
        return;
    }

    const modal = document.getElementById('modal-fast-iti');
    
    try {
        let itinerariosDB = window.fastItiCache;
        if (!itinerariosDB) itinerariosDB = await StorageManager.getItinerarios();
        
        const existing = itinerariosDB.find(i => i.nomePonto.toLowerCase() === nome.toLowerCase());

        if (existing) {
            // Se escolheu algo do autocomplete, apenas ATUALIZA o vínculo
            let vinculadas = existing.entidadeVinculada || '';
            if (!vinculadas.includes(entidadeOriginal)) {
                vinculadas += (vinculadas ? ', ' : '') + entidadeOriginal;
                await db.collection('itinerarios').doc(existing.id_doc || existing.id).update({
                    entidadeVinculada: vinculadas
                });
                notify("Ponto vinculado ao itinerário existente!", "success");
            } else {
                notify("O Ponto Logístico já estava mapeado.", "info");
            }
        } else {
            // Tenta achar a Entidade na memória para herdar o CNPJ e espelhar o GPS
            let entidadeMatch = null;
            let tipoEntidade = 'CLI';
            
            if(window.fornecedoresCacheGlobal) {
                entidadeMatch = window.fornecedoresCacheGlobal.find(f => f.razao.toLowerCase() === entidadeOriginal.toLowerCase());
                if(entidadeMatch) tipoEntidade = 'FOR';
            }
            if(!entidadeMatch && window.clientesCacheGlobal) {
                entidadeMatch = window.clientesCacheGlobal.find(c => c.razao.toLowerCase() === entidadeOriginal.toLowerCase());
            }

            // Se achou, usa o CNPJ, se não, fica AVULSO
            let vinculoDoc = entidadeMatch ? (entidadeMatch.cnpj || entidadeMatch.documento) : 'AVULSO';
            let rotaId = entidadeMatch ? `ITI_${tipoEntidade}_${vinculoDoc}_${Date.now()}` : `ITI_FAST_${Date.now()}`;

            const payload = {
                rotaId: rotaId,
                entidadeVinculada: entidadeOriginal !== nome ? `${nome}, ${entidadeOriginal}` : entidadeOriginal,
                vinculoRaw: vinculoDoc,
                nomePonto: nome,
                isArmazem: false,
                cep: cep,
                endereco: `${rua}, ${num || 'S/N'} - ${bairro}`,
                enderecoCompleto: `${rua}, ${num || 'S/N'} - ${bairro}, ${cid} / ${uf}`,
                rua: rua,
                numero: num || 'S/N',
                bairro: bairro,
                cidadeUF: `${cid} / ${uf}`,
                lat: parseFloat(lat),
                lng: parseFloat(lng),
                latitude: parseFloat(lat),
                longitude: parseFloat(lng),
                cadastradoPor: CURRENT_USER.name,
                timestamp: new Date().toISOString()
            };
            
            // CORREÇÃO 1 e 2: Salva com .set() usando o ID exato e com VinculoRaw correto
            await db.collection('itinerarios').doc(rotaId).set(payload, { merge: true });

            // CORREÇÃO 3: Espelhamento automático para a coleção Clientes/Fornecedores
            if (entidadeMatch && entidadeMatch.id_doc) {
                const col = tipoEntidade === 'CLI' ? 'clientes' : 'fornecedores';
                await db.collection(col).doc(entidadeMatch.id_doc).update({
                    lat: parseFloat(lat),
                    lng: parseFloat(lng)
                });
            }

            notify("Novo Itinerário cadastrado com sucesso!", "success");
        }

        if (modal) modal.remove();
        
        // Refaz a validação da rota no mapa automaticamente
        window.atualizarResumoCarga();
    } catch(e) {
        console.error("Erro ao salvar itinerário:", e);
        notify("Erro ao salvar no banco de dados.", "error");
    }
}