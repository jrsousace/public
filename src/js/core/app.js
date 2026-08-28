/* --- CONFIGURAÇÃO GLOBAL --- */
// Calcula o fuso horário local em milissegundos e ajusta antes do ISOString
const tzOffset = (new Date()).getTimezoneOffset() * 60000;
window.SYSTEM_DATE_STR = (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];
window.CURRENT_USER = null;
window.ROLE_PERMISSIONS = {
    'MASTER':   { level: 4, label: 'DESENVOLVIMENTO', canManageUsers: true, canDeleteAny: true },
    'GESTOR':   { level: 3, label: 'Gestor', canManageUsers: true, canDeleteAny: true },
    'USER':     { level: 2, label: 'Analista/Operador', canManageUsers: false, canDeleteAny: false },
    'TERCEIRO': { level: 1, label: 'Transportadora/Fornecedor', canManageUsers: false, canDeleteAny: false }
}

window.dispatchSmartNotification= async function(message, type, subCategory, creatorId = null) {
    try {
        const batch = db.batch();
        const now = new Date().toISOString();
        let targets = new Set();
        if (creatorId) targets.add(creatorId);
        const usersSnap = await db.collection('usuarios').get();
        usersSnap.forEach(doc => {
            const u = doc.data();
            const role = String(u.role || u.perfil).toUpperCase();
            if (role === 'MASTER') {
                targets.add(doc.id);
            } else if (role === 'GESTOR' || role === 'USER') {
                const areas = u.areas || [];
                if (type === 'STATUS') {
                    if (subCategory === 'AGENDADO' && (areas.includes('Portaria') || areas.includes('Fiscal'))) targets.add(doc.id);
                    if (subCategory === 'ENTRADA' && (areas.includes('Recebimento') || areas.includes('Fiscal'))) targets.add(doc.id);
                    if (subCategory === 'CHEGADA' && (areas.includes('Recebimento') || areas.includes('Fiscal'))) targets.add(doc.id);
                    if (subCategory === 'DESCARGA' && (areas.includes('Portaria') || areas.includes('Fiscal') || areas.includes('Recebimento') || areas.includes('Plan Demanda'))) targets.add(doc.id);
                    if (subCategory === 'SAÍDA' && (areas.includes('Fiscal') || areas.includes('Portaria') || areas.includes('Recebimento'))) targets.add(doc.id);
                } else if (type === 'ANOMALIA') {
                    if (subCategory === 'EXTERNALIDADE' && (areas.includes('Compras') || areas.includes('Comex') || areas.includes('Fretes') || areas.includes('Recebimento') || areas.includes('Plan Demanda'))) targets.add(doc.id);
                    if (subCategory === 'FISCAL' && (areas.includes('Fiscal') || areas.includes('Plan Demanda') || areas.includes('Compras') || areas.includes('Comex') || areas.includes('Recebimento'))) targets.add(doc.id);
                    if (subCategory === 'OPERACIONAL' && (areas.includes('Compras') || areas.includes('Comex') || areas.includes('Fiscal') || areas.includes('Portaria') || areas.includes('Plan Demanda'))) targets.add(doc.id);
                    if (subCategory === 'CRITICA') targets.add(doc.id);
                } else if (type === 'FINANCEIRO') {
                    if (areas.includes('Fretes') || areas.includes('Compras') || areas.includes('Monitoramento')) targets.add(doc.id);
                } else if (type === 'BID_INTERNO') {
                    if (areas.includes('Fretes') || areas.includes('Compras')) targets.add(doc.id);
                }
            } else if (role === 'TERCEIRO') {
                if (type === 'BID_MURAL') targets.add(doc.id);
            }
        });

        targets.forEach(userId => {
            const ref = db.collection('notificacoes').doc();
            batch.set(ref, { userId: userId, message: message, read: false, timestamp: now, type: type });
        });

        await batch.commit();
        console.log(`[SmartNotification] ${targets.size} notificações geradas com sucesso.`);
    } catch(e) { console.error("Erro no roteamento inteligente:", e); }
}

// --- FUNÇÕES AUXILIARES (MOEDA E IDs) ---
window.maskCurrencyBRL = function(input) {
    let v = input.value.replace(/\D/g, '');
    if(!v) { input.value = ''; return; }
    v = (v/100).toFixed(2) + '';
    v = v.replace(".", ",");
    v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
    input.value = "R$ " + v;
}

window.unmaskCurrencyBRL = function(val) {
    if(!val) return 0;
    if(typeof val === 'number') return val;
    return parseFloat(val.replace('R$ ', '').replace(/\./g, '').replace(',', '.'));
}

window.generateInboundID = async function() {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = String(now.getFullYear()).slice(-2);
    const prefix = `${d}${m}${y}`; // Ex: 120326

    // Procura no banco qual foi o último pedido de hoje para gerar o sequencial
    const snapshot = await db.collection('pedidos_inbound')
        .where('inboundId', '>=', prefix + '0000')
        .where('inboundId', '<=', prefix + '9999')
        .get();

    let maxSeq = 0;
    snapshot.docs.forEach(doc => {
        const idStr = doc.data().inboundId;
        if(idStr) {
            const seq = parseInt(idStr.slice(-4));
            if(seq > maxSeq) maxSeq = seq;
        }
    });
    const nextSeq = String(maxSeq + 1).padStart(4, '0');
    return prefix + nextSeq; // Retorna ex: 1203260001
}

/* --- SISTEMA DE SESSÃO E INICIALIZAÇÃO (FIREBASE AUTH) --- */
firebase.auth().onAuthStateChanged(async (user) => {
    if (user) {
        try {
            let userData = null;
            let docId = null;
            // 1. Tenta pelo UID Oficial
            let userDoc = await db.collection('usuarios').doc(user.uid).get();
            if (userDoc.exists) {
                userData = userDoc.data();
                docId = userDoc.id;
            }
            // 2. O RADAR DE PRIVILÉGIOS (Anti-Duplicidade e Correção)
            // Se não achou pelo UID, OU se achou um documento "fantasma" sem cargo, vai procurar o seu documento original pelo E-mail!
            if (!userData || !(userData.role || userData.perfil || userData.Perfil)) {
                const snapshot = await db.collection('usuarios').where('email', '==', user.email).get();
                if (!snapshot.empty) {
                    // Varre todos os documentos com seu e-mail e prioriza resgatar o que tiver cargo MASTER
                    let bestDoc = snapshot.docs[0];
                    for (let doc of snapshot.docs) {
                        const d = doc.data();
                        const p = String(d.role || d.perfil || d.Perfil || '').toUpperCase().trim();
                        if (p === 'MASTER') { bestDoc = doc; break; }
                        if (p === 'GESTOR' && String(bestDoc.data().role || bestDoc.data().perfil).toUpperCase() !== 'MASTER') { bestDoc = doc; }
                    }
                    userData = bestDoc.data();
                    docId = bestDoc.id;
                }
            }
            if (!userData) {
                alert("Erro: Usuário autenticado, mas o banco de dados não o reconhece.");
                firebase.auth().signOut();
                return;
            }
            // 3. Captura o perfil cobrindo TODAS as variações de escrita (Maiúsculas e Minúsculas)
            const perfilBruto = userData.role || userData.perfil || userData.Perfil || userData.Role || 'USER';
            const perfilSeguro = String(perfilBruto).toUpperCase().trim();
            // 4. Monta a sessão local blindada
            window.CURRENT_USER = {
                email: user.email,
                name: userData.name || userData.nome || userData.Nome || 'Usuário',
                role: perfilSeguro,
                cnpjVinculado: userData.cnpjVinculado || '', 
            nomeEmpresa: userData.nomeEmpresa || '',
            areas: userData.areas || []
            };
            window.CURRENT_USER.id = docId;
            if (typeof window.iniciarListenerNotificacoes === 'function') {
                window.iniciarListenerNotificacoes();
            }
            // Trava extra: Verifica se o cargo realmente existe no sistema
            if (!ROLE_PERMISSIONS[CURRENT_USER.role]) {
                alert("Erro de Sistema: O perfil '" + CURRENT_USER.role + "' não está configurado.");
                firebase.auth().signOut();
                return;
            }
            // 5. Atualiza interface com o nome e cargo
            document.getElementById('user-display').innerText = window.CURRENT_USER.name + ' | ' + window.ROLE_PERMISSIONS[window.CURRENT_USER.role].label;
            if (window.CURRENT_USER.role === 'TERCEIRO') { 
                const menuTerceiro = document.getElementById('menu-outbound-terceiro');
                if (menuTerceiro) menuTerceiro.style.display = 'block';
            }
            // 6. TRAVA DE VISÃO DO MENU PARA TERCEIROS
            if (window.ROLE_PERMISSIONS[window.CURRENT_USER.role].level === 1) {
                const sidebar = document.getElementById('sidebar');
                if(sidebar) {
                    const nav = sidebar.querySelector('.nav-container');
                    if(nav) nav.style.display = 'none';
                }
            }
            // 7. Inicia o painel
            goHome();
        } catch (error) {
            console.error("Erro detalhado:", error);
            alert("Falha interna do sistema: " + error.message); 
        }
    } else {
        // Sem sessão, volta para a página de login
        window.location.href = 'login.html';
    }
});

function doLogout() {
    if(confirm("Deseja realmente sair do sistema?")) {
        // Agora o logout é no servidor da Google
        firebase.auth().signOut().then(() => {
            window.location.href = 'login.html';
        });
    }
}

/* --- GERENCIADOR DE DADOS (FIREBASE - NUVEM) --- */
const StorageManager = {
    // -- MÓDULO FORNECEDORES --     
    getFornecedores: async function() {
        try {
            const snapshot = await db.collection('fornecedores').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) {
            console.error("Erro ao buscar fornecedores:", e);
            return []; // Retorna lista vazia se falhar, evitando travar a tela
        }
    },
    getFornecedorById: async function(id) {
        try {
            const doc = await db.collection('fornecedores').doc(id).get();
            return doc.exists ? { id_doc: doc.id, ...doc.data() } : null;
        } catch (e) { return null; }
    },
    updateFornecedor: async function(id, forn) {
        try {
            await db.collection('fornecedores').doc(id).update(forn);
            this.logAction("EDIÇÃO", `Fornecedor atualizado: ${forn.razao}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao atualizar fornecedor." }; }
    },
    saveFornecedoresBatch: async function(fornecedoresList) {
        try {
            // 1. DEDUPLICAÇÃO INTELIGENTE (O Segredo para evitar a quebra do Lote)
            // Se o Protheus exportar o mesmo CPF/CNPJ 2x, o sistema mantém apenas o último e evita o erro.
            const unicos = new Map();
            fornecedoresList.forEach(f => {
                if (f.cnpj) unicos.set(f.cnpj, f);
            });
            const listaFinal = Array.from(unicos.values());
            const batches = [];
            let currentBatch = db.batch();
            let count = 0;
            for (let i = 0; i < listaFinal.length; i++) {
                const forn = listaFinal[i];
                const docRef = db.collection('fornecedores').doc(forn.cnpj);
                currentBatch.set(docRef, forn, { merge: true });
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
            this.logAction("SISTEMA", `Importação Protheus: ${listaFinal.length} Fornecedores únicos.`);
            return { success: true, count: listaFinal.length };
        } catch (e) {
            console.error("Erro no Lote do Firebase:", e);
            return { success: false, msg: "Erro ao gravar lote na base de dados." };
        }
    },
    saveProdutosBatch: async function(produtosList) {
        try {
            // Deduplicação e Sanitização (Evita quebrar o Firebase com IDs inválidos)
            const unicos = new Map();
            produtosList.forEach(p => {
                if (p.codigo) {
                    // 1. Força a conversão para String
                    // 2. Substitui barras (/) por traços (-) para não quebrar a árvore de pastas do Firebase
                    let safeCodigo = String(p.codigo).replace(/\//g, '-').trim();
                    p.codigo = safeCodigo; // Atualiza a propriedade no objeto
                    unicos.set(safeCodigo, p); // Garante que não há SKUs duplicados
                }
            });
            const listaFinal = Array.from(unicos.values());
            const batches = [];
            let currentBatch = db.batch();
            let count = 0;
            for (let i = 0; i < listaFinal.length; i++) {
                const prod = listaFinal[i];
                // O Código do Produto (SKU) sanitizado será a chave (ID)
                const docRef = db.collection('produtos').doc(prod.codigo); 
                currentBatch.set(docRef, prod, { merge: true });
                count++;
                // O Firebase tem limite de 500 gravações por Batch. Fechamos aos 490 por segurança.
                if (count === 490) { 
                    batches.push(currentBatch);
                    currentBatch = db.batch();
                    count = 0;
                }
            }
            // Empurra o último lote (que tem menos de 490)
            if (count > 0) batches.push(currentBatch);
            // Dispara todos os lotes para a cloud
            for (let batch of batches) {
                await batch.commit(); 
            }
            this.logAction("SISTEMA", `Sincronização ERP: ${listaFinal.length} Produtos atualizados.`);
            return { success: true, count: listaFinal.length };
        } catch (e) {
            console.error("Erro no Lote do Firebase (Produtos):", e);
            return { success: false, msg: "Erro ao gravar lote de produtos." };
        }
    },
    saveFornecedor: async function(forn) {
        try {
            // O CNPJ limpo será o ID do documento
            const docRef = db.collection('fornecedores').doc(forn.cnpj);
            await docRef.set(forn, { merge: true }); // Merge cria se não existir, atualiza se existir
            this.logAction("SISTEMA", `Fornecedor avulso salvo: ${forn.razao}`);
            return { success: true };
        } catch(e) { 
            return { success: false, msg: "Erro ao salvar fornecedor avulso." }; 
        }
    },

    // --- MÓDULO EQUIPAMENTOS ---
    getEquipamentos: async function() {
        try {
            const snapshot = await db.collection('equipamentos').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    getEquipamentoById: async function(id) {
        try {
            const doc = await db.collection('equipamentos').doc(id).get();
            return doc.exists ? { id_doc: doc.id, ...doc.data() } : null;
        } catch (e) { return null; }
    },
    saveEquipamento: async function(equip) {
        // Evita placas duplicadas
        const check = await db.collection('equipamentos').where('placa', '==', equip.placa).get();
        if (!check.empty) return { success: false, msg: "Placa já cadastrada no sistema." };
        await db.collection('equipamentos').add(equip);
        return { success: true };
    },
    updateEquipamento: async function(id, equip) {
        try {
            await db.collection('equipamentos').doc(id).update(equip);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao atualizar." }; }
    },
    deleteEquipamento: async function(id_doc) {
        await db.collection('equipamentos').doc(id_doc).delete();
        return { success: true };
    },
    // --- MÓDULO CLIENTES ---
    getClientes: async function() {
        try {
            const snapshot = await db.collection('clientes').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    getClienteById: async function(id) {
        try {
            const doc = await db.collection('clientes').doc(id).get();
            return doc.exists ? { id_doc: doc.id, ...doc.data() } : null;
        } catch (e) { return null; }
    },
    saveClientesBatch: async function(clientesBatch) {
        try {
            let count = 0;
            const chunkSize = 450; // Lote de 450 para evitar estourar o limite de 500 operações do Firebase
            for (let i = 0; i < clientesBatch.length; i += chunkSize) {
                const chunk = clientesBatch.slice(i, i + chunkSize);
                const batch = db.batch();
                chunk.forEach(cliente => {
                    // Cria ID único baseado no CNPJ e Apelido (Filial) para evitar duplicidade
                    const safeApelido = (cliente.apelido || '').replace(/\W/g, '');
                    const docId = `CLI_${cliente.documento}_${safeApelido}`;
                    const docRef = db.collection('clientes').doc(docId);
                    // O { merge: true } garante que contatos e geo salvos antes NÃO sejam apagados
                    batch.set(docRef, cliente, { merge: true });
                    count++;
                });
                await batch.commit();
            }
            return { success: true, count: count };
        } catch (error) { return { success: false, msg: error.message }; }
    },
    saveCliente: async function(cliente) {
        // Verifica se já existe o mesmo CNPJ E o mesmo Apelido de Local
        const check = await db.collection('clientes')
            .where('documento', '==', cliente.documento)
            .where('apelido', '==', cliente.apelido)
            .get();
        if (!check.empty) return { success: false, msg: "Este Ponto de Entrega já está cadastrado para este CNPJ." };
        await db.collection('clientes').add(cliente);
        this.logAction("CADASTRO", `Novo Ponto de Entrega: ${cliente.apelido} (${cliente.razao})`);
        return { success: true };
    },
    updateCliente: async function(id, cliente) {
        try {
            await db.collection('clientes').doc(id).update(cliente);
            this.logAction("EDIÇÃO", `Cliente atualizado: ${cliente.razao}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao atualizar cliente." }; }
    },
    deleteCliente: async function(id_doc) {
        await db.collection('clientes').doc(id_doc).delete();
        return { success: true };
    },
    // Busca dados da coleção 'agendamentos'
    getAppointments: async function() {
        try {
            const snapshot = await db.collection('agendamentos').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) {
            console.error("Erro ao buscar agendamentos:", e);
            return [];
        }
    },
    // Varre agendas de dias anteriores esquecidas e converte em No-Show
    runAutoSweep: async function() {
        try {
            const today = SYSTEM_DATE_STR;
            const appts = await this.getAppointments();
            // Filtra o que é de ontem para trás e ficou "pendurado"
            const pastPending = appts.filter(a => 
                a.date < today && 
                ['AGENDADO', 'ATRASADO', 'CHEGOU', 'EM DESCARGA'].includes(a.status)
            );
            if(pastPending.length > 0) {
                const batch = db.batch();
                const nowIso = new Date().toISOString();
                
                pastPending.forEach(a => {
                    const ref = db.collection('agendamentos').doc(a.id_doc);
                    batch.update(ref, {
                        status: 'ANOMALIA',
                        motivoOcorrencia: 'No-Show (Sistema)',
                        statusObs: 'Baixa automática por virada de dia.',
                        statusUpdatedAt: nowIso,
                        statusUpdatedBy: 'Robô EletraLog',
                        anomaliaCriadaPor: 'Robô EletraLog',  // Para o Diário de Bordo
                        anomaliaCriadaEm: nowIso              // Para o Diário de Bordo
                    });
                });
                await batch.commit();
                this.logAction("SISTEMA", `Auto-Sweep: ${pastPending.length} slots passados viraram No-Show.`);
            }
        } catch(e) { console.error("Erro no Auto-Sweep", e); }
    },
    // Busca dados da coleção 'logs'
    getLogs: async function() {
        try {
            const snapshot = await db.collection('logs').orderBy('timestamp', 'desc').limit(100).get();
            return snapshot.docs.map(doc => doc.data());
        } catch (e) { return []; }
    },
    // Busca usuários
    getUsers: async function() {
        try {
            const snapshot = await db.collection('usuarios').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
        saveAppointments: async function(newAppts) {
        const batch = db.batch(); 
        newAppts.forEach(appt => {
            const docRef = db.collection('agendamentos').doc(); 
            batch.set(docRef, appt);
        });
        await batch.commit();
        if(newAppts.length > 0) {
            const doc = newAppts[0].details ? (newAppts[0].details.poMat || newAppts[0].details.oe || 'Carga') : 'Carga';
            await window.dispatchSmartNotification(`Novo agendamento registado para ${newAppts[0].date}. Doc: ${doc}`, 'STATUS', 'AGENDADO', newAppts[0].userId);
        }
    },
    updateFullAppointmentBlock: async function(oldIdsString, newDataBase, newSlots) {
        try {
            const oldIds = oldIdsString.split(',');
            const batch = db.batch();
            const timestampGrupo = newDataBase.timestamp || new Date().toISOString();
            
            for (let i = 0; i < Math.max(oldIds.length, newSlots.length); i++) {
                if (i < oldIds.length && i < newSlots.length) {
                    const ref = db.collection('agendamentos').doc(oldIds[i]);
                    // Adiciona o timestamp na atualização para garantir que o grupo permaneça amarrado
                    batch.update(ref, { ...newDataBase, time: newSlots[i], timestamp: timestampGrupo });
                } else if (i < oldIds.length && i >= newSlots.length) {
                    const ref = db.collection('agendamentos').doc(oldIds[i]);
                    batch.delete(ref);
                } else if (i >= oldIds.length && i < newSlots.length) {
                    const ref = db.collection('agendamentos').doc();
                    const payload = { 
                        ...newDataBase, 
                        time: newSlots[i], 
                        id: Date.now() + Math.random(),
                        status: 'AGENDADO',
                        userId: CURRENT_USER.id,
                        userName: CURRENT_USER.name,
                        tipoFluxo: newDataBase.tipoFluxo || 'INBOUND',
                        timestamp: timestampGrupo
                    };
                    batch.set(ref, payload);
                }
            }
            await batch.commit();
            this.logAction("EDIÇÃO", `Bloco de agendamento reestruturado (Ref: ${oldIds[0]})`);
            return { success: true };
        } catch(e) {
            console.error(e);
            return { success: false, msg: "Erro ao atualizar bloco de agendamento." };
        }
    },
    cancelAppointment: async function(date, time, location, tipoFluxo = 'INBOUND') {
        const snapshot = await db.collection('agendamentos')
            .where('date', '==', date)
            .where('time', '==', time)
            .where('location', '==', location)
            .get();

        if (snapshot.empty) return { success: false, msg: "Agendamento não encontrado." };

        let doc = snapshot.docs.find(d => (d.data().tipoFluxo || 'INBOUND') === tipoFluxo);
        if(!doc) return { success: false, msg: "Slot já está livre ou pertence a outro fluxo." };
        const appt = doc.data();
        const userRole = ROLE_PERMISSIONS[CURRENT_USER.role];
        // VALIDAÇÃO CORRIGIDA DE PROPRIEDADE
        const isOwner = appt.userId === CURRENT_USER.id;
        const isSameCompany = CURRENT_USER.cnpjVinculado && appt.details && appt.details.cnpjTransp === CURRENT_USER.cnpjVinculado;
        const isGestorOrMaster = userRole.canDeleteAny;
        const isUser = userRole.level === 2; // Analista Interno da Eletra
        if (!isOwner && !isSameCompany && !isGestorOrMaster && !isUser) {
            return { success: false, msg: "Acesso Negado: Apenas o criador ou a própria transportadora podem liberar o slot." };
        }
        try {
            await db.collection('agendamentos').doc(doc.id).delete();
            this.logAction("CANCELAMENTO", `Slot Liberado: ${date} ${time} - ${location} (${tipoFluxo}) por ${CURRENT_USER.name}`);
            return { success: true };
        } catch (e) {
            console.error("Erro ao cancelar no DB:", e);
            return { success: false, msg: "Bloqueio de segurança do servidor. Verifique permissões." };
        }
    },
    // Atualiza o Status Logístico do Agendamento (Monitor)
    updateAppointmentStatus: async function(id_doc, newStatus, realTime = null, asn = null) {
        try {
            const docRef = db.collection('agendamentos').doc(id_doc);
            const docSnap = await docRef.get();
            if (!docSnap.exists) return { success: false };
            const appt = docSnap.data();
            let updatePayload = { status: newStatus };
            if (realTime) {
                if(newStatus === 'CHEGADA') updatePayload.realChegada = realTime;
                if(newStatus === 'ENTRADA') {
                    updatePayload.horaEntrada = realTime;
                    if (asn !== null) updatePayload.asn = asn;
                }
                if(newStatus === 'EM DESCARGA' || newStatus === 'EM CARGA') 
                    updatePayload.realDescarga = realTime;
                if(newStatus === 'SAÍDA') updatePayload.realSaida = realTime;
            }
            await docRef.update(updatePayload);
            this.logAction("ATUALIZAÇÃO STATUS", `Agendamento ${id_doc} mudou para ${newStatus} por ${CURRENT_USER.name}`);
            // --- GATILHO DA NOTIFICAÇÃO DE STATUS ---
            const docName = appt.details ? (appt.details.poMat || appt.details.oe || 'Carga') : 'Carga';
            let subCat = '';
            let msg = '';
            if(newStatus === 'CHEGADA') { subCat = 'CHEGADA'; msg = `Veículo em fila p/ entrada. Doc: ${docName}`; }
            if(newStatus === 'EM DESCARGA' || newStatus === 'EM CARGA') { subCat = 'DESCARGA'; msg = `Veículo em operação na doca. Doc: ${docName}`; }
            if(newStatus === 'SAÍDA') { subCat = 'SAÍDA'; msg = `Operação concluída. Veículo liberado. Doc: ${docName}`; }
            if(subCat) { window.dispatchSmartNotification(msg, 'STATUS', subCat, appt.userId); }
            return { success: true };
        } catch(e) { console.error(e); return { success: false }; }
    },
    // Atualiza o Status de Vários Slots Agrupados de uma vez
    updateStatusBatch: async function(id_docs, newStatus, obs, motivoOcorrencia = "", asn = null) {
        try {
            const batch = db.batch();
            const nowIso = new Date().toISOString();
            id_docs.forEach(id => {
                const ref = db.collection('agendamentos').doc(id);
                let updateData = {
                    status: newStatus,
                    statusObs: obs,
                    motivoOcorrencia: motivoOcorrencia,
                    statusUpdatedAt: nowIso,
                    statusUpdatedBy: CURRENT_USER.name
                };
                if(newStatus === 'CHEGOU') updateData.horaChegada = nowIso;
                if(newStatus === 'ENTRADA') {
                    updateData.horaEntrada = nowIso;
                    if (asn !== null) {
                        updateData.asn = asn;
                    }
                }
                if(newStatus === 'EM DESCARGA') updateData.horaDescarga = nowIso;
                if(newStatus === 'FINALIZADO') updateData.horaSaida = nowIso;
                // Grava o Diário de Bordo da Criação
                if(newStatus === 'ANOMALIA') {
                    updateData.anomaliaCriadaPor = CURRENT_USER.name;
                    updateData.anomaliaCriadaEm = nowIso;
                }
                batch.update(ref, updateData);
            });
            await batch.commit();
            this.logAction("MONITOR", `Status em lote alterado p/ ${newStatus} (${id_docs.length} slots)`);

            // --- GATILHO DA NOTIFICAÇÃO DE STATUS ---
            if (id_docs.length > 0) {
                const firstDocSnap = await db.collection('agendamentos').doc(id_docs[0]).get();
                if (firstDocSnap.exists) {
                    const appt = firstDocSnap.data();
                    const docName = appt.details ? (appt.details.poMat || appt.details.oe || 'Carga') : 'Carga';
                    let subCat = '';
                    let msg = '';
                    if(newStatus === 'CHEGOU') { subCat = 'CHEGADA'; msg = `Veículo em fila p/ entrada. Doc: ${docName}`; }
                    if(newStatus === 'ENTRADA') { subCat = 'ENTRADA'; msg = `Veículo com entrada autorizada. Doc: ${docName}`; }
                    if(newStatus === 'EM DESCARGA' || newStatus === 'EM CARGA') { subCat = 'DESCARGA'; msg = `Veículo em operação na doca. Doc: ${docName}`; }
                    if(newStatus === 'FINALIZADO') { subCat = 'SAÍDA'; msg = `Operação concluída. Veículo liberado. Doc: ${docName}`; }
                    if(subCat) { window.dispatchSmartNotification(msg, 'STATUS', subCat, appt.userId); }
                }
            }

            return { success: true };
        } catch(e) {
            console.error(e);
            return { success: false, msg: "Erro ao atualizar status em lote." };
        }
    },
    saveTratativa: async function(idsString, planoAcao, acaoAgenda, temposManuais) {
        try {
            const batch = db.batch();
            const id_docs = idsString.split(',');
            const nowIso = new Date().toISOString();
            const now = new Date();
            const currentTime = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
            const todayStr = SYSTEM_DATE_STR;
            const docsData = [];
            for (let id of id_docs) {
                const docRef = db.collection('agendamentos').doc(id);
                const snap = await docRef.get();
                if (snap.exists) docsData.push({ id, ref: docRef, time: snap.data().time, date: snap.data().date });
            }
            docsData.sort((a, b) => a.time.localeCompare(b.time));
            docsData.forEach((doc, index) => {
                let updateData = {
                    anomaliaTratada: true,
                    planoAcao: planoAcao,
                    anomaliaTratadaPor: CURRENT_USER.name, // Assinatura Diário de Bordo
                    anomaliaTratadaEm: nowIso              // Assinatura Diário de Bordo
                };
                if (acaoAgenda === 'CANCELAR') {
                    updateData.status = 'CANCELADO';
                    let isFutureSlot = (doc.date > todayStr) || (doc.date === todayStr && doc.time > currentTime);
                    if (index > 0 && isFutureSlot) batch.delete(doc.ref);
                    else batch.update(doc.ref, updateData);

                } else if (acaoAgenda === 'RESOLVER_MANUAL') {
                    updateData.status = 'FINALIZADO'; 
                    if (temposManuais.chegada) updateData.horaChegada = `${doc.date}T${temposManuais.chegada}:00`;
                    if (temposManuais.descarga) updateData.horaDescarga = `${doc.date}T${temposManuais.descarga}:00`;
                    if (temposManuais.saida) updateData.horaSaida = `${doc.date}T${temposManuais.saida}:00`;
                    batch.update(doc.ref, updateData);

                } else {
                    updateData.status = 'AGENDADO'; // MANTER (Volta para a tela do monitor)
                    updateData.anomaliaTratada = true; // Força a saída da tela de anomalias
                    batch.update(doc.ref, updateData);
                }
            });
            // UNICO COMMIT DA TRANSAÇÃO DO BANCO
            await batch.commit();
            this.logAction("OCORRÊNCIA", `Tratativa (${acaoAgenda}) p/ lote ${id_docs.length} slots`);
            
            // ESTEIRA LOGÍSTICA: SE MANTEVE MAS A DATA DO SISTEMA VIROU, OBRIGA EDIÇÃO DO ETA
            if (acaoAgenda === 'MANTER') {
                const docBase = docsData[0]; // Pega o slot principal
                if (docBase && docBase.date < todayStr) {
                    alert('Atenção Operacional: A entrega foi MANTIDA, mas a data original do agendamento já venceu (Ficou no passado). O sistema abrirá a tela de edição para que você atualize o novo ETA (Nova Data/Hora) do veículo para o Monitor de hoje.');
                    if (typeof window.prepararEdicaoAgendamento === 'function') {
                        setTimeout(() => { window.prepararEdicaoAgendamento(idsString); }, 500);
                    }
                }
            }
            return { success: true };
        } catch(e) {
            console.error(e);
            return { success: false, msg: "Erro ao salvar tratativa." };
        }
    },
    saveUser: async function(userData, password) {
        try {
            // Garante que o canal secundário existe. Se não existir, ele cria na hora.
            let secondaryApp;
            try {
                secondaryApp = firebase.app("Secondary");
            } catch (err) {
                secondaryApp = firebase.initializeApp(firebase.app().options, "Secondary");
            }
            
            // 1. Cria a conta no Auth e captura a credencial
            const userCredential = await secondaryApp.auth().createUserWithEmailAndPassword(userData.email, password);
            
            // 2. Extrai o UID oficial gerado pelo Firebase Auth
            const novoUid = userCredential.user.uid;
            
            // 3. Usa o UID como NOME DO DOCUMENTO (.doc) no Firestore
            await db.collection('usuarios').doc(novoUid).set(userData);
            
            // Desloga apenas o app secundário para não derrubar o Gestor que está criando a conta
            secondaryApp.auth().signOut();
            this.logAction("SISTEMA", `Novo utilizador criado: ${userData.email} (UID: ${novoUid})`);
            return { success: true };
        } catch(e) { 
            console.error("Erro na criação do usuário:", e);
            return { success: false, msg: "Erro: " + e.message }; 
        }
    },

    deleteUser: async function(userId) {
        const snapshot = await db.collection('usuarios').where('id', '==', userId).get();
        if (snapshot.empty) return { success: false, msg: "Usuário não encontrado." };
        
        const doc = snapshot.docs[0];
        if (doc.data().role === 'MASTER') return { success: false, msg: "Não pode excluir Master." };
        
        await db.collection('usuarios').doc(doc.id).delete();
        try {
            await db.collection('proprios').doc(doc.id).delete();
            await db.collection('terceiros').doc(doc.id).delete();
        } catch(e) { console.error("Erro ao limpar coleções acessórias de usuário:", e); }
        return { success: true };
    },

    // --- MÓDULO MOTORISTAS ---
    getMotoristas: async function() {
        try {
            const snapshot = await db.collection('motoristas').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    getMotoristaById: async function(id) {
        try {
            const doc = await db.collection('motoristas').doc(id).get();
            return doc.exists ? { id_doc: doc.id, ...doc.data() } : null;
        } catch (e) { return null; }
    },
    saveMotorista: async function(motorista) {
        const check = await db.collection('motoristas').where('cpf', '==', motorista.cpf).get();
        if (!check.empty) return { success: false, msg: "CPF já cadastrado na base." };
        await db.collection('motoristas').add(motorista);
        this.logAction("CADASTRO", `Novo Motorista: ${motorista.nome}`);
        return { success: true };
    },
    updateMotorista: async function(id, motorista) {
        try {
            await db.collection('motoristas').doc(id).update(motorista);
            this.logAction("EDIÇÃO", `Motorista atualizado: ${motorista.nome}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao atualizar motorista." }; }
    },
    deleteMotorista: async function(id_doc) {
        await db.collection('motoristas').doc(id_doc).delete();
        return { success: true };
    },

    // --- MÓDULO TRANSPORTADORAS ---
    getTransportadoras: async function() {
        try {
            const snapshot = await db.collection('transportadoras').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    
    // Busca uma única transportadora pelo ID (Para Edição)
    getTransportadoraById: async function(id) {
        try {
            const doc = await db.collection('transportadoras').doc(id).get();
            return doc.exists ? { id_doc: doc.id, ...doc.data() } : null;
        } catch (e) { return null; }
    },

    saveTransportadora: async function(transp) {
        const check = await db.collection('transportadoras').where('cnpj', '==', transp.cnpj).get();
        if (!check.empty) return { success: false, msg: "CNPJ já cadastrado no sistema." };
        await db.collection('transportadoras').add(transp);
        this.logAction("CADASTRO", `Nova Transportadora: ${transp.razao}`);
        return { success: true };
    },

    updateTransportadora: async function(id, transp) {
        try {
            await db.collection('transportadoras').doc(id).update(transp);
            this.logAction("EDIÇÃO", `Transportadora atualizada: ${transp.razao}`);
            return { success: true };
        } catch(e) {
            return { success: false, msg: "Erro ao atualizar." };
        }
    },

    deleteTransportadora: async function(id_doc) {
        await db.collection('transportadoras').doc(id_doc).delete();
        return { success: true };
    },
    // ---------------------------------

    logAction: function(action, details) {
        db.collection('logs').add({
            timestamp: new Date().toISOString(),
            user: CURRENT_USER.name,
            action: action,
            details: details
        });
    },

    // --- MÓDULO ITINERÁRIOS ---
    getItinerarios: async function() {
        try {
            const snapshot = await db.collection('itinerarios').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    saveItinerario: async function(itinerario) {
        try {
            // O ID será uma mescla da Origem com o último Destino (CEP) para facilitar busca do roteirizador
            await db.collection('itinerarios').doc(itinerario.rotaId).set(itinerario, { merge: true });
            this.logAction("ROTEIRIZAÇÃO", `Nova Rota Consolidada: ${itinerario.rotaId}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao salvar itinerário." }; }
    },

    // --- MÓDULO INBOUND: CARGA DE PEDIDOS ---
    getPedidosInbound: async function() {
        try {
            const snapshot = await db.collection('pedidos_inbound').orderBy('timestamp', 'desc').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    savePedidoInbound: async function(pedido) {
        try {
            await db.collection('pedidos_inbound').add(pedido);
            this.logAction("INBOUND", `Nova solicitação de coleta gerada: ${pedido.referenciaPrincipal}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao salvar pedido de coleta." }; }
    },
    // NOVA FUNÇÃO DE ATUALIZAÇÃO (SERVICE DESK)
    updatePedidoInbound: async function(id_doc, updates) {
        try {
            await db.collection('pedidos_inbound').doc(id_doc).update(updates);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao atualizar pedido." }; }
    },

    // --- MÓDULO TABELAS DE FRETE ---
    getTabelasFrete: async function() {
        try {
            const snapshot = await db.collection('tabelas_frete').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    saveTabelaFrete: async function(tabela) {
        try {
            await db.collection('tabelas_frete').add(tabela);
            this.logAction("COMERCIAL", `Nova Tabela de Frete: ${tabela.transportadora} p/ Região ${tabela.regiaoDestino}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao salvar tabela de frete." }; }
    },
    saveBidLance: async function(lance) {
        try {
            await db.collection('bid_lances').add(lance);
            if(typeof this.logAction === 'function') {
                this.logAction("NEGOCIAÇÃO", `Proposta enviada para OE ${lance.oe}`);
            }
            return { success: true };
        } catch(e) { 
            console.error("Erro ao enviar lance:", e); 
            return { success: false, msg: "Erro ao enviar proposta." }; 
        }
    },
    // --- MÓDULO VIAGENS ---
    getViagens: async function() {
        try {
            if (!window.CURRENT_USER) return [];

            // Se for TERCEIRO, solicita apenas os dados autorizados pelas Security Rules
            if (window.ROLE_PERMISSIONS[window.CURRENT_USER.role].level === 1) {
                const uCnpj = String(window.CURRENT_USER.cnpjVinculado || "").replace(/\D/g, '');
                
                // Pede apenas o Mural e as Viagens captadas, evitando o bloqueio do Firebase
                const qMural = db.collection('viagens').where('statusTracking', 'in', ['OE DISPONÍVEL', 'PUBLICADA (NO MURAL)']).get();
                const qMinhas = db.collection('viagens').where('transportadoraCNPJ', '==', uCnpj).get();
                
                const [snapMural, snapMinhas] = await Promise.all([qMural, qMinhas]);
                
                let lista = [];
                snapMural.forEach(doc => lista.push({ id_doc: doc.id, ...doc.data() }));
                snapMinhas.forEach(doc => {
                    if (!lista.find(i => i.id_doc === doc.id)) {
                        lista.push({ id_doc: doc.id, ...doc.data() });
                    }
                });
                return lista;
            }

            // GESTORES / EQUIPE INTERNA mantêm a busca global
            const snapshot = await db.collection('viagens').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { 
            console.error("Erro Crítico no getViagens:", e); 
            return []; 
        }
    },
    saveViagem: async function(viagem) {
        try {
            await db.collection('viagens').add(viagem);
            this.logAction("VIAGEM", `Nova viagem iniciada: OE ${viagem.oe}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao salvar viagem." }; }
    },
    updateViagemStatus: async function(id_doc, novoStatus) {
        try {
            await db.collection('viagens').doc(id_doc).update({ statusTracking: novoStatus, dataUltimoStatus: new Date().toISOString() });
            this.logAction("TRACKING", `OE atualizada para: ${novoStatus}`);
            return { success: true };
        } catch(e) { return { success: false }; }
    },
    addViagemEvent: async function(id_doc, evento) {
        try {
            const docRef = db.collection('viagens').doc(id_doc);
            const docSnap = await docRef.get();
            if(!docSnap.exists) return {success: false};
            let viagem = docSnap.data();
            let eventos = viagem.eventos || [];
            eventos.push(evento);
            let payload = { eventos: eventos, statusTracking: evento.status, dataUltimoStatus: new Date().toISOString() };
            await docRef.update(payload);
            this.logAction("TRACKING", `OE ${viagem.oe} atualizada: ${evento.status}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao adicionar evento." }; }
    },
    registrarCanhoto: async function(id_doc, dadosCanhoto) {
        try {
            await db.collection('viagens').doc(id_doc).update({
                statusTracking: 'CONTA PRESTADA',
                dadosCanhoto: dadosCanhoto,
                dataPrestacaoContas: new Date().toISOString()
            });
            this.logAction("CANHOTO", `Prestação de contas OK para OE associada.`);
            return { success: true };
        } catch(e) { return { success: false }; }
    },

    // REGISTRO DE BENCHMARK (CONSOLIDAÇÃO HISTÓRICA)
    saveBenchmarkFrete: async function(dados) {
        try {
            await db.collection('benchmark_fretes').add({
                ...dados,
                dataConsolidacao: new Date().toISOString()
            });
            return { success: true };
        } catch(e) {
            console.error("Erro ao salvar benchmark:", e);
            return { success: false };
        }
    },

    // --- MÓDULO ADITIVOS (DESPESAS EXTRAS) ---
    getAditivos: async function() {
        try {
            const snapshot = await db.collection('aditivos').get();
            return snapshot.docs.map(doc => ({ id_doc: doc.id, ...doc.data() }));
        } catch (e) { return []; }
    },
    saveAditivo: async function(aditivo) {
        try {
            await db.collection('aditivos').add(aditivo);
            this.logAction("FINANCEIRO", `Solicitação de Aditivo gerada para OE: ${aditivo.oe}`);
            return { success: true };
        } catch(e) { return { success: false, msg: "Erro ao gerar aditivo." }; }
    },
    updateAditivoTratativa: async function(id_doc, status, justificativaGestor) {
        try {
            await db.collection('aditivos').doc(id_doc).update({
                status: status,
                justificativaAprovacao: justificativaGestor,
                avaliadoPor: CURRENT_USER.name,
                dataAvaliacao: new Date().toISOString()
            });
            this.logAction("FINANCEIRO", `Aditivo ${status} por ${CURRENT_USER.name}`);
            return { success: true };
        } catch(e) { return { success: false }; }
    },
    clearData: async function() {
        alert("Limpeza global desativada na versão online por segurança.");
    }
};
window.StorageManager = StorageManager;

function toggleModule(id) {
    const el = document.getElementById(id);
    const isActive = el.classList.contains('active');
    document.querySelectorAll('.module-group').forEach(g => g.classList.remove('active'));
    if (!isActive) el.classList.add('active');
}
// Abre e fecha o menu lateral no celular
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('active');
}
function switchTab(tabId) {
    const content = document.querySelectorAll('.tab-content');
    const btns = document.querySelectorAll('.tab-btn');
    content.forEach(c => c.classList.remove('active'));
    btns.forEach(b => b.classList.remove('active'));
    const target = document.getElementById(tabId);
    if(target) target.classList.add('active');
    if(event && event.currentTarget) event.currentTarget.classList.add('active');
}

/* --- FUNÇÕES ASSÍNCRONAS DE CARGA --- */
async function goHome() {
    document.getElementById('view-title').innerText = "Dashboard Principal";
    document.getElementById('view-breadcrumb').innerText = "Sistemas Eletra Energy";
    // ---------------------------------------------------------------------
    // TELA EXCLUSIVA B2B: VISÃO DE FORNECEDORES E TRANSPORTADORAS (TERCEIRO)
    // ---------------------------------------------------------------------
    if (ROLE_PERMISSIONS[CURRENT_USER.role].level === 1) {
        const workspace = document.getElementById('workspace');
        const sidebar = document.getElementById('sidebar');
        if (sidebar && sidebar.classList.contains('active')) sidebar.classList.remove('active');

        const template = document.getElementById('tpl-home-b2b');
        if (template) {
            workspace.innerHTML = '';
            const clone = template.content.cloneNode(true);
            
            clone.getElementById('b2b-user-name').textContent = CURRENT_USER.name;
            clone.getElementById('b2b-user-cnpj').textContent = window.formatarCnpjVisual ? window.formatarCnpjVisual(CURRENT_USER.cnpjVinculado) : CURRENT_USER.cnpjVinculado;
            
            const wrapper = document.createElement('div');
            wrapper.appendChild(clone);
            
            wrapper.addEventListener('click', function(e) {
                const btnNav = e.target.closest('.btn-nav-b2b');
                if (btnNav) {
                    loadPage(btnNav.getAttribute('data-page'), btnNav.getAttribute('data-mod'));
                }
            });
            workspace.appendChild(wrapper);
        }
        return; // Trava a execução. O B2B não carrega o Auto-sweep nem o Monitoramento Interno.
    }
    await StorageManager.runAutoSweep();
    const appts = await StorageManager.getAppointments();
    
    const meusAgendamentos = appts.filter(a => a.userId === CURRENT_USER.id && a.status !== 'FINALIZADO' && a.status !== 'CANCELADO').length;
    const ocorrenciasAbertas = appts.filter(a => a.status === 'ANOMALIA' && !a.anomaliaTratada).length;
    
    const workspace = document.getElementById('workspace');
    const template = document.getElementById('tpl-home-interno');
    if (template && workspace) {
        workspace.innerHTML = '';
        const clone = template.content.cloneNode(true);
        
        clone.getElementById('home-user-name').textContent = CURRENT_USER.name.split(' ')[0];
        clone.getElementById('home-count-ag').textContent = meusAgendamentos;
        clone.getElementById('home-count-oc').textContent = ocorrenciasAbertas;
        
        const inpDate = clone.getElementById('home-date');
        if(inpDate) inpDate.value = SYSTEM_DATE_STR;

        const wrapper = document.createElement('div');
        wrapper.appendChild(clone);
        
        wrapper.addEventListener('click', function(e) {
            const btnNav = e.target.closest('.btn-nav-home');
            if (btnNav) {
                loadPage(btnNav.getAttribute('data-page'), btnNav.getAttribute('data-mod'));
                return;
            }
            if (e.target.closest('#btn-print-agenda')) {
                printDailySchedule();
                return;
            }
        });
        
        wrapper.addEventListener('change', function(e) {
            if (e.target.id === 'home-date' || e.target.id === 'home-loc') {
                updateHomeLog();
            }
        });

        workspace.appendChild(wrapper);
    }

    document.querySelectorAll('.module-group').forEach(g => g.classList.remove('active'));
    
    const sidebar = document.getElementById('sidebar');
    if (sidebar && sidebar.classList.contains('active')) {
        sidebar.classList.remove('active');
    }

    updateHomeLog();
}

window.updateHomeLog = function() {
    const d = document.getElementById('home-date').value;
    const l = document.getElementById('home-loc').value;
    if(typeof updateLogPanel === 'function') updateLogPanel(d, l);
}

function loadPage(page, module) {
    const workspace = document.getElementById('workspace');
    workspace.classList.remove('monitor-active'); // Garante que o timer de inatividade do monitor pare
    document.getElementById('view-title').innerText = page;
    document.getElementById('view-breadcrumb').innerText = module + " > " + page;
    if (page === 'Transportadora') { window.renderTransportadora(workspace); }
    else if (page === 'Equipamento') { window.renderEquipamento(workspace); }
    else if (page === 'Cliente') { window.renderCliente(workspace); }
    else if (page === 'Produto') { window.renderProduto(workspace); }
    else if (page === 'Fornecedor') { window.renderFornecedor(workspace); }
    else if (page === 'Motorista') { window.renderMotorista(workspace); }
    else if (page === 'Itinerários') { window.renderItinerarios(workspace); }
    else if (page === 'Tabelas de Frete') { window.renderTabelasFrete(workspace); }
    else if (page === 'Carga de pedidos') { window.renderCargaPedidos(workspace); }
    else if (page === 'Consolidação de Carga') {window.renderConsolidacaoCarga(workspace);}
    else if (page === 'Roteirizador') { window.renderRoteirizador(workspace); }
    else if (page === 'Ordens de embarque') {window.renderOrdensEmbarque(workspace);}
    else if (page === 'Viagens') { window.renderViagens(workspace); }
    else if (page === 'Agendamentos') { window.renderAgendamentos(workspace); }
    else if (page === 'Manifestos') { window.rendermanifestos(workspace); }
    else if (page === 'Aditivos') { window.renderAditivos(workspace); }
    else if (page === 'Monitor') { window.renderMonitor(workspace); }
    else if (page === 'Ocorrências') { window.renderOcorrencias(workspace); }
    else if (page === 'Diário de bordo') { window.renderDiarioDeBordo(workspace); }
    else if (page === 'Gestão de Canhotos') { window.renderGestaoCanhotos(workspace); }
    else if (page === 'OTD') { window.renderRelatorioOTD(workspace); }
    else if (page === 'Efetividade') { window.renderRelatorioEfetividade(workspace); }
    else if (page === 'Lead Times') { window.renderRelatorioLeadTimes(workspace); }
    else if (page === 'Financeiro') { window.renderRelatorioFinanceiro(workspace); }
    else if (page === 'Anomalias') { window.renderRelatorioAnomalias(workspace); }
    else if (page === 'Transportadoras') { window.renderRelatorioTransportadoras(workspace); }
    else if (page === 'Fornecedores') { window.renderRelatorioFornecedores(workspace); }
    else if (page === 'Importação de CTE') { window.renderImportacaoCTE(workspace); }
    else if (page === 'Próprio') { window.renderProprio(workspace); }
    else if (page === 'Terceiro') { window.renderTerceiro(workspace); }
    else if (page === 'Perfis e Permissões') { window.renderUsersPage(workspace); }
    else if (page === 'Templates') { window.renderTemplates(workspace); }
    else if (page === 'Logs do Sistema') { window.renderLogsPage(workspace); }
    else if (page === 'Limpeza de Dados') { window.renderLimpezaDados(workspace); }
    else { workspace.innerHTML = `<div class="card"><h3>${page}</h3><p>Em desenvolvimento.</p></div>`; }
    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('active');
    }
}

function generateAutoPass() {
    const mat = document.getElementById('new-mat').value.trim();
    const name = document.getElementById('new-name').value.trim();
    if (mat && name) {
        // Pega a matrícula + primeira letra de cada nome
        document.getElementById('new-pass').value = mat + name.split(' ').map(n => n[0]).join('').toUpperCase();
    }
}
/* --- LOGS E IMPRESSÃO (ASSÍNCRONO) --- */
function toggleLogPanel() { const p=document.getElementById('log-panel'); p.style.display=(p.style.display==='none')?'block':'none'; }

async function updateLogPanel(date, location) {
    const div = document.getElementById('log-content'); if(!div) return;
    div.innerHTML = "Carregando...";

    const allAppts = await StorageManager.getAppointments();
    const currentAppts = allAppts.filter(a => a.date===date && a.location===location).sort((a,b)=>a.time.localeCompare(b.time));
    
    // 1. LÓGICA DE AGRUPAMENTO (Por Agendamento exato)
    const groupedAppts = {};
    currentAppts.forEach(a => {
        const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`; 
        if(!groupedAppts[key]) {
            groupedAppts[key] = {
                timeStart: a.time,
                timeEnd: a.time,
                details: a.details,
                userName: a.userName
            };
        }
        if (a.time < groupedAppts[key].timeStart) groupedAppts[key].timeStart = a.time;
        if (a.time > groupedAppts[key].timeEnd) groupedAppts[key].timeEnd = a.time;
    });

    const calcRealEnd = (timeStr) => {
        let [h, m] = timeStr.split(':').map(Number);
        m += 10;
        if (m >= 60) { h++; m -= 60; }
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    let html = `<h4 style="color:var(--eletra-aqua); margin-bottom:5px; border-bottom:1px solid #444; font-size:0.75rem;">Agenda Vigente (${date.split('-').reverse().join('/')} - ${location})</h4>`;
    
    const groupedValues = Object.values(groupedAppts);
    if (groupedValues.length === 0) { html += `<div style="font-style:italic; color:#777; font-size:0.7rem;">Vazio.</div>`; } 
    else {
        groupedValues.sort((a, b) => a.timeStart.localeCompare(b.timeStart)).forEach(g => { 
            const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
            const tipoDesc = g.details.tipoVeiculo ? ` | Veículo: ${g.details.tipoVeiculo}` : '';
            const emailBtn = `<button class="mark-btn" style="padding:2px 6px; font-size:0.6rem; border-color:var(--eletra-aqua); color:var(--eletra-aqua); margin-left:10px;" onclick="copyBookingConfirmation('${g.details.poMat}', '${g.details.nf}', '${g.details.fornecedor || g.details.transp || ''}', '${date}', '${timeWindow}', 'CONFIRMAR')"><i class="fa-solid fa-envelope"></i> E-mail</button>`;
            html += `<div style="border-bottom:1px solid #333; padding:8px 0; font-size:0.75rem; display:flex; justify-content:space-between; align-items:center;">
                        <div><strong style="color:#fff;">${timeWindow}</strong> | Sol: ${g.details.solicitante||'-'} | Comp: ${g.details.comprador||'-'}${tipoDesc} | <span style="color:#888;">Agendado por: ${g.userName}</span></div>
                        <div>${emailBtn}</div>
                     </div>`;            
        });
    }
    
    const allLogs = await StorageManager.getLogs();
    html += `<h4 style="color:var(--eletra-orange); margin-top:15px; margin-bottom:5px; border-top:1px solid #444; font-size:0.75rem;">Últimos Eventos do Sistema</h4>`;
    allLogs.forEach(l => {
        html += `<div style="border-bottom:1px solid #333; padding:2px 0; font-family:monospace; font-size:0.65rem;"><span style="color:#666;">[${new Date(l.timestamp).toLocaleString('pt-BR')}]</span> <span style="color:${l.action.includes('CANCEL')?'#FF3131':'#00D4FF'}">${l.action}</span> ${l.user}: ${l.details}</div>`;
    });
    div.innerHTML = html;
}

window.renderLogsPage = function(container) {
    const template = document.getElementById('tpl-logs');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-logs não encontrado.</div>';
        return;
    }
    
    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);
    
    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('#btn-refresh-logs')) {
            refreshLogTables();
        }
    });
    
    container.appendChild(wrapper);
    refreshLogTables();
}

async function refreshLogTables() {
    const area = document.getElementById('audit-table-area');
    if(!area) return;
    const logs = await StorageManager.getLogs();
    let html = `<table class="data-table"><thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Detalhes</th></tr></thead><tbody>`;
    logs.forEach(l => {
        html += `<tr><td>${new Date(l.timestamp).toLocaleString()}</td><td>${l.user}</td><td>${l.action}</td><td>${l.details}</td></tr>`;
    });
    html += `</tbody></table>`;
    area.innerHTML = html;
}

async function printDailySchedule() {
    const dateInput = document.getElementById('home-date') || document.getElementById('in-date');
    const date = dateInput ? dateInput.value : SYSTEM_DATE_STR;
    const allAppts = await StorageManager.getAppointments();
    const appts = allAppts.filter(a => a.date === date);
    if(appts.length === 0) { notify("Nada para imprimir."); return; }
    const doca = appts.filter(a => a.location === 'Doca').sort((a,b)=>a.time.localeCompare(b.time));
    const portaria = appts.filter(a => a.location === 'Portaria').sort((a,b)=>a.time.localeCompare(b.time));
    
    const generateGroupedRows = (list) => {
        if(list.length === 0) return '<tr><td colspan="7" style="text-align:center;">Nenhum agendamento</td></tr>';
        
        const calcRealEnd = (timeStr) => {
            let [h, m] = timeStr.split(':').map(Number);
            m += 10;
            if (m >= 60) { h++; m -= 60; }
            return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
        };

        const grouped = {};
        list.forEach(a => {
            const key = a.timestamp || `${a.details.poMat}_${a.details.nf}_${a.location}`;
            if(!grouped[key]) {
                grouped[key] = {
                    timeStart: a.time,
                    timeEnd: a.time,
                    details: a.details,
                    userName: a.userName
                };
            }
            if (a.time < grouped[key].timeStart) grouped[key].timeStart = a.time;
            if (a.time > grouped[key].timeEnd) grouped[key].timeEnd = a.time;
        });
        
        return Object.values(grouped).sort((a, b) => a.timeStart.localeCompare(b.timeStart)).map(g => {
            const timeWindow = `${g.timeStart} às ${calcRealEnd(g.timeEnd)}`;
            const transpInfo = g.details.tipoVeiculo ? `${g.details.transp||'-'} (${g.details.tipoVeiculo})` : (g.details.transp||'-');
            return `<tr><td style="white-space:nowrap;"><b>${timeWindow}</b></td><td>${transpInfo}</td><td>${g.details.ctrc||'-'}</td><td>${g.details.solicitante||'-'}</td><td>${g.details.comprador||'-'}</td><td>${g.userName}</td><td>PO: ${g.details.poMat} / NF: ${g.details.nf}</td></tr>`;
        }).join('');
    };

    const win = window.open('', '', 'height=800,width=950');
    win.document.write(`<html><head><title>Agenda EletraLog</title><style>body{font-family:Arial,sans-serif;font-size:12px}table{width:100%;border-collapse:collapse;margin-bottom:20px;}th,td{border:1px solid #ccc;padding:8px;text-align:left;}th{background:#eee}</style></head><body><h1>Agenda EletraLog - ${date.split('-').reverse().join('/')}</h1><h2>DOCA</h2><table><thead><tr><th>Horário(s)</th><th>Transp. (Veículo)</th><th>CTRC</th><th>Solicitante</th><th>Comprador</th><th>Usuário Logado</th><th>Ref (PO / NF)</th></tr></thead><tbody>${generateGroupedRows(doca)}</tbody></table><h2>PORTARIA</h2><table><thead><tr><th>Horário(s)</th><th>Transp. (Veículo)</th><th>CTRC</th><th>Solicitante</th><th>Comprador</th><th>Usuário Logado</th><th>Ref (PO / NF)</th></tr></thead><tbody>${generateGroupedRows(portaria)}</tbody></table><p style="text-align:right; font-size:10px; color:#666;">Impresso em: ${new Date().toLocaleString('pt-BR')}</p></body></html>`);
    win.document.close();
    win.print();
}

window.notify = function(msg, type='success') {
    const bar = document.getElementById('notification-bar');
    const toast = document.createElement('div');
    toast.className = 'toast';
    if(type === 'error') toast.style.borderLeftColor = '#FF3131'; 
    if(type === 'info') toast.style.borderLeftColor = '#00D4FF'; 
    toast.innerHTML = `<i class="fa-solid fa-bell" style="margin-right:10px;"></i> ${msg}`;
    bar.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}
window.handleEdit = function(){ notify("Modo edição ativado."); }

function showBookingInfo(u,p,s,t,tipo,obs) { 
    StorageManager.getAppointments().then(appts => {
        const appt = appts.find(a => a.timestamp === t);
        if(appt) {
            let msg = `🔒 ${appt.userName} | PO: ${appt.details.poMat} | Sol: ${appt.details.solicitante || '?'}`;
            if(appt.details.tipoVeiculo) msg += ` | Veíc: ${appt.details.tipoVeiculo}`;
            if(appt.details.obs) msg += ` | Obs: ${appt.details.obs}`;
            notify(msg, "info");
        }
    });
}

window.copyBookingConfirmation = function(poMat, nf, forn, data, hora, acao) {
    const isCancelamento = acao === 'CANCELAR';
    const corTema = isCancelamento ? '#FF3131' : '#00D4FF';
    const titulo = isCancelamento ? 'Cancelamento de Agendamento' : 'Confirmação de Agendamento';
    const userEmail = CURRENT_USER.email || 'Não cadastrado';
    const userTel = CURRENT_USER.telefone || 'Não cadastrado';
    const html = `
        <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px;">
            <h3 style="color: ${corTema}; border-bottom: 2px solid ${corTema}; padding-bottom: 5px; margin-top: 0;">
                ${isCancelamento ? '🚫' : '✅'} ${titulo} - Inbound Eletra Energy
            </h3>
            <p>Prezados,</p>
            <p>${isCancelamento ? 'Informamos que o agendamento abaixo foi <strong>CANCELADO</strong> em nosso sistema e a doca foi liberada.' : 'Informamos que o seu agendamento foi <strong>CONFIRMADO</strong> com sucesso em nosso sistema de recebimento.'}</p>
            
            <table border="1" cellpadding="8" cellspacing="0" style="border-collapse: collapse; width: 100%; border-color: #ccc; margin-top:15px; margin-bottom:15px;">
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; width: 35%; color: #555;">Fornecedor/Transp.</th>
                    <td style="font-weight: bold; color: #000;">${forn || 'Conforme NF'}</td>
                </tr>
                <tr>
                    <th style="text-align: left; color: #555;">Documentos Ref.</th>
                    <td><strong>NF:</strong> ${nf} &nbsp;|&nbsp; <strong>PO:</strong> ${poMat}</td>
                </tr>
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; color: #555;">Data Agendada</th>
                    <td style="font-weight: bold;">${data.split('-').reverse().join('/')}</td>
                </tr>
                <tr>
                    <th style="text-align: left; color: #555;">Horário (Janela)</th>
                    <td style="font-weight: bold; color: ${corTema};">${hora}</td>
                </tr>
                <tr style="background-color: #f9f9f9;">
                    <th style="text-align: left; color: #555;">Local de Entrega</th>
                    <td>Eletra Energy - Matriz (Doca de Recebimento)</td>
                </tr>
            </table>
            
            ${!isCancelamento ? `
            <p style="font-size: 0.85em; color: #666; margin-bottom:20px;">
                <strong>⚠️ REGRAS DE RECEBIMENTO:</strong><br>
                - A tolerância de atraso é de 15 minutos.<br>
                - O motorista deve apresentar EPI obrigatório (Bota e Colete).<br>
                - Em caso de atraso, o veículo estará sujeito a reencaixe ou recusa.
            </p>` : ''}
            
            <p style="margin: 5px 0; font-size: 0.9em;">Atenciosamente,</p>
            <p style="margin: 5px 0; font-weight: bold; color: var(--eletra-aqua);">${CURRENT_USER.name}</p>
            <p style="margin: 0; font-size: 0.85em; color: #777;">Logística Eletra Energy<br>Email: ${userEmail}<br>Tel: ${userTel}</p>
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
        notify("Texto de e-mail copiado! Cole no seu Outlook/Gmail.", "info");
    } catch (err) {
        notify("Erro ao copiar para a área de transferência.", "error");
    }
    
    window.getSelection().removeAllRanges();
    document.body.removeChild(tempElement);
}


function triggerCSVImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async function(event) { await processarCSVProtheus(event.target.result); };
        reader.readAsText(file, 'ISO-8859-1'); 
    };
    input.click();
}

let fornecedoresCache = [];

async function carregarDropdownFornecedores() {
    fornecedoresCache = await StorageManager.getFornecedores();
    let dataListCnpj = document.getElementById('lista-fornecedores-cnpj');
    if (!dataListCnpj) {
        dataListCnpj = document.createElement('datalist');
        dataListCnpj.id = 'lista-fornecedores-cnpj';
        document.body.appendChild(dataListCnpj);
    }
    dataListCnpj.innerHTML = fornecedoresCache.map(f => `<option value="${f.cnpj}">${f.razao}</option>`).join('');
    let dataListNome = document.getElementById('lista-fornecedores-nome');
    if (!dataListNome) {
        dataListNome = document.createElement('datalist');
        dataListNome.id = 'lista-fornecedores-nome';
        document.body.appendChild(dataListNome);
    }
    dataListNome.innerHTML = fornecedoresCache.map(f => `<option value="${f.razao}">${f.cnpj}</option>`).join('');
    let dataListMisto = document.getElementById('lista-fornecedores-misto');
    if (!dataListMisto) {
        dataListMisto = document.createElement('datalist');
        dataListMisto.id = 'lista-fornecedores-misto';
        document.body.appendChild(dataListMisto);
    }
    dataListMisto.innerHTML = fornecedoresCache.map(f => `<option value="${f.razao}">CNPJ: ${f.cnpj}</option><option value="${f.cnpj}">${f.razao}</option>`).join('');
}

window.openGeradorViagem = function(id_doc) {
    const appt = window.viagensCacheData.appts.find(a => a.id_doc === id_doc);
    if(!appt) return;

    document.getElementById('mv-id-appt').value = id_doc;
    document.getElementById('mv-valor-nf').value = appt.details.valorNF || 0;
    
    document.getElementById('mv-transp').innerText = appt.details.transp || 'Não informada';
    document.getElementById('mv-uf').innerText = appt.details.uf || 'Não informado';
    document.getElementById('mv-veiculo').innerText = appt.details.tipoVeiculo || '-';
    document.getElementById('mv-carga-print').innerText = 'R$ ' + Number(appt.details.valorNF || 0).toLocaleString('pt-BR');
    document.getElementById('mv-km').value = '';
    document.getElementById('res-frete').innerText = 'R$ 0,00';
    document.getElementById('res-adv').innerText = 'R$ 0,00';
    document.getElementById('res-total').innerText = 'R$ 0,00';
    document.getElementById('modal-viagem-backdrop').style.display = 'block';
    document.getElementById('viagem-modal').style.display = 'block';
}

window.simularRating = function() {
    const id_doc = document.getElementById('mv-id-appt').value;
    const appt = window.viagensCacheData.appts.find(a => a.id_doc === id_doc);
    const tabelas = window.viagensCacheData.tabelas;
    const km = parseFloat(document.getElementById('mv-km').value) || 0;
    const valorNf = parseFloat(document.getElementById('mv-valor-nf').value) || 0;

    const transpAlvo = appt.details.transp.toUpperCase();
    const ufAlvo = appt.details.uf.toUpperCase();

    let tabelaAlvo = null;

    // 1. Busca Prioritária: Tabela Dedicada (Transportadora E Estado)
    let tabDedicada = tabelas.find(t => t.transportadora.toUpperCase() === transpAlvo && t.regiaoDestino.toUpperCase() === ufAlvo);

    if (tabDedicada) {
        tabelaAlvo = tabDedicada;
        notify("Tabela Dedicada aplicada para precificação.", "info");
    } else {
        // 2. Fallback: Busca Tabela Target (Geral do Estado)
        let tabTarget = tabelas.find(t => t.transportadora.toUpperCase() === 'TARGET' && t.regiaoDestino.toUpperCase() === ufAlvo);
        if (tabTarget) {
            tabelaAlvo = tabTarget;
            notify("Tabela Dedicada não encontrada. Tabela TARGET aplicada por Fallback.", "warning");
        } else {
            notify("Nenhuma tabela Dedicada ou Target encontrada para esta UF. Utilize frete spot.", "error");
            return;
        }
    }

    let custoBase = 0;
    if (tabelaAlvo.tipoCustoPrincipal === 'KM') {
        if(km <= 0) { notify("Insira os KMs da Rota para calcular.", "error"); return; }
        custoBase = km * (parseFloat(tabelaAlvo.valorFixoOuKm) || 0);
    } else {
        custoBase = parseFloat(tabelaAlvo.valorFixoOuKm) || 0;
    }

    let pctAdValorem = 0;
    if (valorNf <= 999999.99) pctAdValorem = parseFloat(tabelaAlvo.adValoremParam?.faixa1 || 0.10);
    else if (valorNf <= 2000000.00) pctAdValorem = parseFloat(tabelaAlvo.adValoremParam?.faixa2 || 0.125);
    else pctAdValorem = parseFloat(tabelaAlvo.adValoremParam?.faixa3 || 0.15);

    let valorAdValorem = valorNf * (pctAdValorem / 100);
    let custoTotal = custoBase + valorAdValorem;
    
    // Injeta na simulação se foi usada a Target ou Dedicada
    window.viagensCacheData.simulacaoAtual = { 
        custoBase, valorAdValorem, custoTotal, 
        tabelaUsada: tabelaAlvo.id_doc, 
        matrizUsada: tabDedicada ? 'DEDICADA' : 'TARGET' 
    };

    const formatBRL = (val) => Number(val).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    document.getElementById('res-frete').innerText = 'R$ ' + formatBRL(custoBase);
    document.getElementById('res-adv').innerText = `R$ ${formatBRL(valorAdValorem)} (${pctAdValorem}%)`;
    document.getElementById('res-total').innerText = 'R$ ' + formatBRL(custoTotal);
    notify("Cálculo efetuado com sucesso!", "success");
}

window.confirmarViagem = async function() {
    const id_doc = document.getElementById('mv-id-appt').value;
    const appt = window.viagensCacheData.appts.find(a => a.id_doc === id_doc);
    const sim = window.viagensCacheData.simulacaoAtual;

    if(!sim) { notify("Faça a simulação primeiro.", "error"); return; }
    if(!confirm("Gerar Viagem e enviar camião para Trânsito?")) return;

    const viagem = {
        idAgendamento: id_doc,
        oe: appt.details.oe,
        nf: appt.details.nf,
        cliente: appt.details.cliente,
        destinoUF: appt.details.uf,
        transportadora: appt.details.transp,
        veiculo: appt.details.tipoVeiculo,
        placa: appt.details.placa,
        distanciaKm: document.getElementById('mv-km').value,
        custoPrevistoBase: sim.custoBase,
        custoAdValorem: sim.valorAdValorem,
        custoPrevistoTotal: sim.custoTotal,
        tabelaAplicadaId: sim.tabelaUsada,
        statusTracking: 'CT-E EMITIDO',
        dataCriacao: new Date().toISOString(),
        geradoPor: CURRENT_USER.name
    };

    const res = await StorageManager.saveViagem(viagem);
    if(res.success) {
        document.getElementById('modal-viagem-backdrop').style.display='none'; 
        document.getElementById('viagem-modal').style.display='none';
        notify("Camião despachado e Rastreio Iniciado!", "success");
        renderViagens(document.getElementById('workspace'));
    } else { notify(res.msg, "error"); }
}

window.avancarTracking = async function(id_doc, statusAtual) {
    const fluxos = {
        'CT-E EMITIDO': 'EM TRÂNSITO',
        'AGUARDANDO INÍCIO': 'EM TRÂNSITO',
        'PRONTO PARA INÍCIO': 'EM TRÂNSITO',
        'EM TRÂNSITO': 'NO DESTINO',
        'NO DESTINO': 'ENTREGUE (POD)'
    };
    
    const proximo = fluxos[statusAtual];
    if(!proximo) { notify("Esta etapa de tracking não permite avanço direto.", "info"); return; }
    
    try {
        // Puxa os dados atualizados para auditar se a frota foi declarada
        const docViagem = await db.collection('viagens').doc(id_doc).get();
        if(!docViagem.exists) return;
        const v = docViagem.data();

        // O HARD LOCK: Bloqueia o início de qualquer viagem "Fantasma"
        if (proximo === 'EM TRÂNSITO') {
            if (!v.placa || !v.motorista || v.placa === '' || v.motorista === '') {
                notify("BLOQUEIO: A Transportadora não pode entrar 'Em Trânsito' sem informar Placa e Motorista.", "error");
                // Força o pop-up de inserção de frota antes de avançar
                if (typeof abrirModalAlocacaoVeiculo === 'function') {
                    abrirModalAlocacaoVeiculo(id_doc);
                }
                return; // Aborta o avanço até que o formulário seja salvo
            }
        }

        if(!confirm(`O veículo está prestes a avançar para: ${proximo}. Confirmar apontamento GPS?`)) return;
        
        const agoraISO = new Date().toISOString();
        let payloadUpdate = { 
            statusTracking: proximo, 
            dataUltimoStatus: agoraISO 
        };

        // Auditoria Silenciosa de SLA na hora da Largada
        if (proximo === 'EM TRÂNSITO' && v.deadlineComparecimento) {
            if (new Date() > new Date(v.deadlineComparecimento)) {
                notify("Alerta: Início de viagem registado fora da janela de SLA acordada.", "warning");
                payloadUpdate.historico = firebase.firestore.FieldValue.arrayUnion({
                    data: agoraISO, usuario: window.CURRENT_USER.name,
                    evento: `Viagem iniciada COM ATRASO (SLA estourado).`
                });
            } else {
                payloadUpdate.historico = firebase.firestore.FieldValue.arrayUnion({
                    data: agoraISO, usuario: window.CURRENT_USER.name,
                    evento: `Viagem iniciada NO PRAZO.`
                });
            }
        }

        await db.collection('viagens').doc(id_doc).update(payloadUpdate);
        notify("Status de Rastreamento atualizado!", "success");
        renderViagens(document.getElementById('workspace'));

    } catch(e) {
        console.error(e);
        notify("Falha de rede ao avançar etapa.", "error");
    }
}

window.autoFillTransp = function(inputElement, tipoBusca) {
    const valorDigitado = inputElement.value.trim().toUpperCase();
    const rawDigitado = inputElement.value.replace(/\D/g, '');
    const campoNome = document.getElementById('t-razao');
    const campoCnpj = document.getElementById('t-cnpj');
    
    let fornecedorEncontrado = null;

    if (tipoBusca === 'cnpj' && rawDigitado.length >= 11) {
        fornecedorEncontrado = fornecedoresCache.find(f => f.cnpj === rawDigitado);
        if (fornecedorEncontrado) campoNome.value = fornecedorEncontrado.razao;
    } else if (tipoBusca === 'nome' && valorDigitado.length > 3) {
        fornecedorEncontrado = fornecedoresCache.find(f => f.razao && f.razao.toUpperCase() === valorDigitado);
        if (fornecedorEncontrado) {
            campoCnpj.value = fornecedorEncontrado.cnpj;
            applyCpfCnpjMask(campoCnpj);
        }
    }
}

window.autoFillFornecedor = function(inputElement, tipoBusca) {
    const valorDigitado = inputElement.value.trim().toUpperCase();
    const rawDigitado = inputElement.value.replace(/\D/g, '');
    const isCarga = inputElement.id.startsWith('cp-');
    const idCnpj = isCarga ? 'cp-forn-cnpj' : 'input-cnpj-fornecedor';
    const idNome = isCarga ? 'cp-forn-nome' : 'input-fornecedor';
    const campoNome = document.getElementById(idNome);
    const campoCnpj = document.getElementById(idCnpj);
    if(campoNome) campoNome.style.borderColor = "var(--border-color)";
    if(campoCnpj) campoCnpj.style.borderColor = "var(--border-color)";
    let fornecedorEncontrado = null;
    if (tipoBusca === 'cnpj' && rawDigitado.length >= 11) {
        fornecedorEncontrado = fornecedoresCache.find(f => f.cnpj === rawDigitado);
        if (fornecedorEncontrado && campoNome) campoNome.value = fornecedorEncontrado.razao;
    } else if (tipoBusca === 'nome' && valorDigitado.length > 3) {
        fornecedorEncontrado = fornecedoresCache.find(f => f.razao && f.razao.toUpperCase() === valorDigitado);
        if (fornecedorEncontrado && campoCnpj) {
            campoCnpj.value = fornecedorEncontrado.cnpj;
            if(typeof applyCpfCnpjMask === 'function') applyCpfCnpjMask(campoCnpj);
        }
    }
}

/* --- UTILITÁRIOS: MÁSCARAS --- */
window.applyCpfCnpjMask = function(input) {
    let v = input.value.replace(/\D/g, '');
    if (v.length <= 11) { // Máscara de CPF
        v = v.replace(/(\d{3})(\d)/, '$1.$2');
        v = v.replace(/(\d{3})(\d)/, '$1.$2');
        v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    } else { // Máscara de CNPJ
        v = v.replace(/^(\d{2})(\d)/, '$1.$2');
        v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
        v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
        v = v.replace(/(\d{4})(\d{1,2})$/, '$1-$2');
    }
    input.value = v;
}

window.applyCepMask = function(input) {
    let v = input.value.replace(/\D/g, '');
    if (v.length > 8) v = v.slice(0, 8);
    if (v.length > 5) {
        v = v.replace(/^(\d{5})(\d)/, '$1-$2');
    }
    input.value = v;
}

/* =========================================
   MÓDULO FINANCEIRO / TRANSPORTE: ADITIVOS E DESPESAS
   ========================================= */
async function renderAditivos(container) {
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> A carregar base financeira...</div>';
    
    const [viagens, aditivos] = await Promise.all([
        StorageManager.getViagens(),
        StorageManager.getAditivos()
    ]);

    const isGestor = ROLE_PERMISSIONS[CURRENT_USER.role].canDeleteAny;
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
                <button class="mark-btn" style="border-color:#39FF14; color:#39FF14; padding:4px 8px; font-size:0.65rem;" onclick="julgarAditivo('${a.id_doc}', 'APROVADO')">APROVAR</button>
                <button class="mark-btn" style="border-color:#FF3131; color:#FF3131; padding:4px 8px; font-size:0.65rem; margin-top:4px;" onclick="julgarAditivo('${a.id_doc}', 'REPROVADO')">GLOSAR</button>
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

    container.innerHTML = `
        <div class="props-container" style="height:auto; min-height:650px;">
            <div class="props-tabs">
                <button class="tab-btn active" onclick="switchTab('ad-solicitar')">Novo Pleito / Aditivo</button>
                <button class="tab-btn" onclick="switchTab('ad-pendentes')" style="color:var(--eletra-orange);">Tribunal Financeiro (${pendentes.length})</button>
                <button class="tab-btn" onclick="switchTab('ad-historico')">Histórico</button>
            </div>
            
            <div id="ad-solicitar" class="tab-content active">
                <div class="card" style="background:#111; border-color:var(--eletra-orange);">
                    <h4 style="color:var(--eletra-orange); margin-bottom:15px;"><i class="fa-solid fa-file-invoice"></i> Abertura de Chamado para Custos Extras</h4>
                    
                    <fieldset class="prop-group">
                        <legend>REFERÊNCIA DA VIAGEM</legend>
                        <div class="form-row-col">
                            <label>Selecione a Ordem de Embarque Ativa*</label>
                            <select id="ad-viagem">
                                <option value="">-- Selecione a OE em Trânsito --</option>
                                ${opcoesViagens}
                            </select>
                        </div>
                    </fieldset>

                    <fieldset class="prop-group" style="margin-top:15px;">
                        <legend>DADOS DA DESPESA / ADITIVO</legend>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                            <div class="form-row-col">
                                <label style="color:var(--eletra-aqua);">Natureza da Despesa*</label>
                                <select id="ad-natureza">
                                    <option value="">Selecione...</option>
                                    <option value="Diária de Atraso (Estadia)">Diária de Atraso (Estadia)</option>
                                    <option value="Taxa de Capatazia / Chapa">Taxa de Capatazia / Chapa</option>
                                    <option value="Pernoite">Pernoite Extra</option>
                                    <option value="Falso Frete / Retorno">Falso Frete / Retorno Vazio</option>
                                    <option value="Outros">Outros</option>
                                </select>
                            </div>
                            <div class="form-row-col">
                                <label style="color:#39FF14;">Valor Pleiteado (R$)*</label>
                                <input type="number" id="ad-valor" placeholder="Ex: 950.00" step="0.01">
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="prop-group" style="margin-top:15px;">
                        <legend>JUSTIFICATIVA E COMPROVANTE</legend>
                        <div class="form-row-col" style="margin-bottom:10px;">
                            <label>Justificativa Técnica (Obrigatório)*</label>
                            <textarea id="ad-justificativa" rows="3" style="width:100%; padding:10px; background:#0B0E11; color:white; border:1px solid #444; border-radius:4px; resize:none;" placeholder="Descreva detalhadamente o motivo da cobrança e aponte dados do comprovativo..."></textarea>
                        </div>
                    </fieldset>

                    <div class="props-footer" style="margin-top:20px; border:none; background:transparent; padding:0;">
                        <button class="mark-btn action apply" style="width:100%; border-color:var(--eletra-orange); color:var(--eletra-orange);" onclick="salvarNovoAditivo()"><i class="fa-solid fa-paper-plane"></i> ENVIAR PARA APROVAÇÃO</button>
                    </div>
                </div>
            </div>

            <div id="ad-pendentes" class="tab-content">
                <p style="color:#aaa; font-size:0.8rem; margin-bottom:15px;">Custos pleiteados que necessitam de auditoria do Gestor Logístico antes de integrarem a fatura final.</p>
                <div style="overflow-x:auto;">
                    <table class="data-table">
                        <thead><tr><th>OE / Transportadora</th><th>Natureza / Solicitante</th><th>Valor (R$)</th><th>Justificativa Apresentada</th><th>Julgamento</th></tr></thead>
                        <tbody>${rowsPendentes || '<tr><td colspan="5" style="text-align:center; padding:20px;">Nenhum pleito pendente de aprovação.</td></tr>'}</tbody>
                    </table>
                </div>
            </div>

            <div id="ad-historico" class="tab-content">
                <div style="overflow-x:auto;">
                    <table class="data-table">
                        <thead><tr><th>O.E.</th><th>Despesa</th><th>Valor</th><th>Decisão Final</th><th>Avaliador</th></tr></thead>
                        <tbody>${rowsHistorico || '<tr><td colspan="5" style="text-align:center; padding:20px;">Nenhum histórico registado.</td></tr>'}</tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
}

/* =========================================
   MOTOR DE IMPORTAÇÃO E CRUZAMENTO (ERP + MATRIZ DE ENTREGAS)
   ========================================= */
window.abrirImportadorClientes = function() {
    let modal = document.getElementById('modal-import-clientes');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-import-clientes';
        modal.innerHTML = `
            <div style="position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.8); z-index:9998;"></div>
            <div style="position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:var(--bg-asfalto); padding:25px; border-radius:8px; border:1px solid var(--eletra-orange); z-index:9999; width:90%; max-width:500px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
                <h3 style="color:var(--eletra-orange); margin-bottom:15px;"><i class="fa-solid fa-file-csv"></i> Importação de Clientes (ERP + Matriz)</h3>
                <p style="color:#aaa; font-size:0.85rem; margin-bottom:20px;">Selecione os dois ficheiros. O sistema cruzará os dados fiscais do ERP com as regras operacionais da Matriz de Entregas.</p>
                
                <div class="form-row-col" style="margin-bottom:15px;">
                    <label style="color:var(--eletra-aqua);">1. Base do ERP (clientes_compras.csv)</label>
                    <input type="file" id="file-erp" accept=".csv" style="background:#0B0E11; border:1px solid #444; padding:8px; width:100%; color:white;">
                </div>
                
                <div class="form-row-col" style="margin-bottom:25px;">
                    <label style="color:#39FF14;">2. Matriz de Entregas (Restrições.csv)</label>
                    <input type="file" id="file-matriz" accept=".csv" style="background:#0B0E11; border:1px solid #444; padding:8px; width:100%; color:white;">
                </div>

                <div style="display:flex; justify-content:flex-end; gap:10px;">
                    <button class="mark-btn action" onclick="document.getElementById('modal-import-clientes').style.display='none'">CANCELAR</button>
                    <button class="mark-btn action apply" style="border-color:var(--eletra-orange); color:var(--eletra-orange);" onclick="processarCruzamentoCSVs()">PROCESSAR UNIFICAÇÃO</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    modal.style.display = 'block';
}

window.processarCruzamentoCSVs = async function() {
    const fileERP = document.getElementById('file-erp').files[0];
    const fileMatriz = document.getElementById('file-matriz').files[0];

    if(!fileERP) { notify("O ficheiro do ERP é obrigatório.", "error"); return; }

    notify("Iniciando leitura e cruzamento de dados. Aguarde...", "info");
    document.getElementById('modal-import-clientes').style.display = 'none';

    // Função auxiliar para ler ficheiros como Promise
    const readFileAsync = (file, encoding) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = e => resolve(e.target.result);
            reader.onerror = e => reject(e);
            reader.readAsText(file, encoding);
        });
    };

    try {
        let matrixRules = [];
        
        // 1. Processa a Matriz (se enviada)
        if (fileMatriz) {
            const matText = await readFileAsync(fileMatriz, 'UTF-8');
            const matLines = matText.split('\n');
            for(let i=1; i<matLines.length; i++) {
                const cols = matLines[i].split(',');
                // Índice 1 é o Nome do Cliente no ficheiro Excel convertido
                if(cols.length > 5 && cols[1] && cols[1].trim() !== 'Cliente') {
                    matrixRules.push({
                        clienteStr: cols[1].trim().toUpperCase(),
                        carretaBau: cols[2] ? cols[2].trim() : '',
                        carretaSider: cols[3] ? cols[3].trim() : '',
                        truck: cols[4] ? cols[4].trim() : '',
                        sobreposicao: cols[5] ? cols[5].trim() : '',
                        dimensoes: cols[6] ? cols[6].trim() : '',
                        horario: cols[7] ? cols[7].trim() : '',
                        agendamento: cols[8] ? cols[8].trim() : '',
                        obs: cols[9] ? cols[9].trim() : ''
                    });
                }
            }
        }

        // 2. Processa o ERP (clientes_compras.csv)
        const erpText = await readFileAsync(fileERP, 'ISO-8859-1');
        const erpLines = erpText.split('\n');
        let count = 0;

        for(let i=1; i<erpLines.length; i++) {
            const cols = erpLines[i].split(';');
            if(cols.length < 9) continue;

            const rawCnpj = cols[0].replace(/\D/g, '');
            if(!rawCnpj) continue;

            const razao = cols[3] ? cols[3].trim().toUpperCase() : '';
            const fantasia = cols[4] ? cols[4].trim().toUpperCase() : '';

            // 3. O Cruzamento: Verifica se o nome da Matriz está contido na Razão ou Fantasia do ERP
            let restricoes = null;
            if (matrixRules.length > 0) {
                const regraMatch = matrixRules.find(r => razao.includes(r.clienteStr) || fantasia.includes(r.clienteStr));
                if (regraMatch) restricoes = regraMatch;
            }

            const payload = {
                cnpj: rawCnpj,
                razao: razao,
                fantasia: fantasia,
                cep: cols[7] ? cols[7].trim() : '',
                uf: cols[8] ? cols[8].trim() : '',
                cidade: cols[9] ? cols[9].trim() : '',
                restricoes: restricoes,
                dataAtualizacao: new Date().toISOString()
            };

            await db.collection('clientes').doc(rawCnpj).set(payload, {merge: true});
            count++;
        }

        notify(`Sucesso! ${count} Clientes processados e unidos à Matriz de Transporte.`, "success");
        if(typeof carregarDropdownClientes === 'function') carregarDropdownClientes();

    } catch(err) {
        console.error(err);
        notify("Erro ao processar os ficheiros CSV.", "error");
    }
}

/* =========================================
   MOTOR VISUAL DE NOTIFICAÇÕES (REAL-TIME)
   ========================================= */
function initNotificationSystem() {
    let bellContainer = document.getElementById('notif-bell-container');
    if(!bellContainer) {
        const headerRight = document.querySelector('header > div:last-child');
        if(headerRight) {
            const notifHTML = `
                <div id="notif-bell-container" style="position:relative; display:inline-block; margin-right:20px; cursor:pointer;" onclick="toggleNotifPanel()">
                    <i class="fa-solid fa-bell" style="font-size:1.2rem; color:var(--eletra-aqua);"></i>
                    <span id="notif-badge" style="display:none; position:absolute; top:-5px; right:-8px; background:#FF3131; color:white; border-radius:50%; font-size:0.6rem; padding:2px 5px; font-weight:bold;">0</span>
                    
                    <div id="notif-panel" style="display:none; position:absolute; top:30px; right:0; width:320px; background:var(--bg-asfalto); border:1px solid var(--eletra-orange); border-radius:8px; box-shadow:0 10px 30px rgba(0,0,0,0.8); z-index:10000; text-align:left;">
                        <div style="padding:15px; border-bottom:1px solid #333; font-weight:bold; color:var(--eletra-orange);">Centro de Alertas</div>
                        <div id="notif-list" style="max-height:300px; overflow-y:auto; padding:10px;"></div>
                    </div>
                </div>
            `;
            headerRight.insertAdjacentHTML('afterbegin', notifHTML);
        }
    }

    db.collection('notificacoes').where('userId', '==', CURRENT_USER.id).where('read', '==', false).onSnapshot(snapshot => {
        const badge = document.getElementById('notif-badge');
        const list = document.getElementById('notif-list');
        if(!badge || !list) return;

        if(snapshot.empty) {
            badge.style.display = 'none';
            list.innerHTML = '<div style="color:#888; font-size:0.8rem; text-align:center; padding:10px;">Tudo limpo por aqui.</div>';
            return;
        }

        badge.style.display = 'inline-block';
        badge.innerText = snapshot.size;

        let html = '';
        snapshot.forEach(doc => {
            const n = doc.data();
            html += `
            <div style="padding:10px; border-bottom:1px solid #333; font-size:0.75rem; color:#ddd; display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.2);">
                <div style="flex:1;">
                    <span style="color:var(--eletra-aqua); font-weight:bold; font-size:0.6rem;">${n.category || 'SISTEMA'}</span><br>
                    ${n.message}
                </div>
                <button class="mark-btn" style="border-color:#39FF14; color:#39FF14; padding:2px 6px; margin-left:10px;" onclick="markNotifRead('${doc.id}', event)" title="Lido"><i class="fa-solid fa-check"></i></button>
            </div>`;
        });
        list.innerHTML = html;
    });
}

/* =========================================
   MÓDULO: USUÁRIOS TERCEIROS (VÍNCULO DE CNPJ)
   ========================================= */
window.renderTerceiro = async function(container) {
    if (ROLE_PERMISSIONS[CURRENT_USER.role].level < 3) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3></div>`; return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> A carregar terceiros...</div>';

    let usuarios = [];
    let terceirosDB = {};
    try {
        const snapU = await db.collection('usuarios').get();
        snapU.forEach(d => {
            const role = String(d.data().role || d.data().perfil).toUpperCase();
            if(role === 'TERCEIRO') usuarios.push({ id: d.id, ...d.data() });
        });

        // Lê o novo banco de dados "terceiros"
        const snapT = await db.collection('terceiros').get();
        snapT.forEach(d => { terceirosDB[d.id] = d.data(); });
    } catch(e) {}

    window.usuariosTerceirosCache = usuarios;

    let rows = usuarios.map(u => {
        const t = terceirosDB[u.id] || {};
        const cnpjStr = t.cnpjVinculado ? `<strong style="color:var(--eletra-aqua);">${t.cnpjVinculado}</strong>` : '<span style="color:#FF3131;">Sem Vínculo</span>';
        const empStr = t.nomeEmpresa || '-';
        
        return `
        <tr style="border-bottom:1px solid #333;">
            <td><strong>${u.name || u.nome || '-'}</strong><br><span style="font-size:0.65rem; color:#888;">${u.email}</span></td>
            <td>${cnpjStr}</td>
            <td>${empStr}</td>
            <td style="text-align:right;"><button class="mark-btn action" style="border-color:var(--eletra-aqua); color:var(--eletra-aqua);" onclick="abrirEditorTerceiro('${u.id}')">VINCULAR EMPRESA</button></td>
        </tr>`;
    }).join('');

    container.innerHTML = `
        <div class="props-container" style="height:auto; min-height:600px; padding:25px;">
            <h3 style="color:var(--eletra-aqua); margin-bottom:5px;"><i class="fa-solid fa-truck"></i> Funil de Terceiros</h3>
            <p style="font-size:0.8rem; color:#aaa; margin-bottom:20px;">Vincule a credencial a uma Transportadora ou Fornecedor para garantir acesso restrito às cargas.</p>
            
            <div id="editor-terceiro" style="display:none; background:#111418; padding:20px; border:1px solid var(--eletra-aqua); border-radius:8px; margin-bottom:20px;">
                <h4 style="color:var(--eletra-aqua); margin-bottom:15px;" id="et-nome">Vincular: </h4>
                <input type="hidden" id="et-id">
                
                <div style="display:grid; grid-template-columns: 1fr 2fr; gap:15px;">
                    <div class="form-row-col">
                        <label>CNPJ da Empresa:</label>
                        <input type="text" id="et-cnpj" placeholder="Apenas números" style="background:#0B0E11; border:1px solid #333; color:white; padding:8px; width:100%;">
                    </div>
                    <div class="form-row-col">
                        <label>Razão Social / Fantasia:</label>
                        <input type="text" id="et-razao" style="background:#0B0E11; border:1px solid #333; color:white; padding:8px; width:100%;">
                    </div>
                </div>
                
                <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
                    <button class="mark-btn action" onclick="document.getElementById('editor-terceiro').style.display='none'">CANCELAR</button>
                    <button class="mark-btn action apply" style="border-color:#39FF14; color:#39FF14;" onclick="salvarTerceiro()">APLICAR VÍNCULO</button>
                </div>
            </div>

            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead><tr><th>Credencial</th><th>CNPJ Vinculado</th><th>Empresa Representada</th><th>Ações</th></tr></thead>
                    <tbody>${rows || '<tr><td colspan="4" style="text-align:center;">Nenhum terceiro encontrado.</td></tr>'}</tbody>
                </table>
            </div>
        </div>
    `;
}

window.abrirEditorTerceiro = function(id) {
    const u = window.usuariosTerceirosCache.find(x => x.id === id);
    if(!u) return;
    document.getElementById('et-id').value = id;
    document.getElementById('et-nome').innerText = `Vincular: ${u.name || u.nome}`;
    document.getElementById('et-cnpj').value = u.cnpjVinculado || '';
    document.getElementById('et-razao').value = u.nomeEmpresa || '';
    
    document.getElementById('editor-terceiro').style.display = 'block';
    document.getElementById('editor-terceiro').scrollIntoView({behavior: "smooth"});
}

window.salvarTerceiro = async function() {
    const id = document.getElementById('et-id').value;
    const cnpj = document.getElementById('et-cnpj').value.replace(/\D/g, '');
    const razao = document.getElementById('et-razao').value.trim();
    
    if(!cnpj || !razao) { notify("CNPJ e Razão Social são obrigatórios.", "error"); return; }

    notify("Salvando no DB Terceiros...", "info");
    try {
        // Grava no NOVO DB "terceiros"
        await db.collection('terceiros').doc(id).set({ cnpjVinculado: cnpj, nomeEmpresa: razao, atualizadoEm: new Date().toISOString() }, {merge: true});
        // Espelha no DB "usuarios" para a restrição de login funcionar
        await db.collection('usuarios').doc(id).update({ cnpjVinculado: cnpj, nomeEmpresa: razao });
        
        notify("Vínculo aplicado!", "success");
        renderTerceiro(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao salvar.", "error"); }
}

window.gerarLinhasProdutosHtml = function(lista) {
    if (!lista || lista.length === 0) return '<tr><td colspan="4" style="text-align:center; padding: 20px;">Nenhum produto no catálogo.</td></tr>';
    
    return lista.map(p => `
        <tr style="border-bottom:1px solid #333;">
            <td><strong style="color:var(--eletra-aqua);">${p.codigo}</strong></td>
            <td>
                ${p.descricao}<br>
                <span style="font-size:0.65rem; color:#888;">
                    Grupo: <strong style="color:white;">${p.grupo || '-'}</strong> | 
                    Tipo/Cat: <strong style="color:white;">${p.tipo || p.categoria || '-'}</strong> | 
                    NCM: <strong style="color:white;">${p.ncm || '-'}</strong>
                </span><br>
                <span style="font-size:0.65rem; color:var(--eletra-orange);">
                    📦 Embalagem/Caixa: <strong style="color:white;">${p.tipoCaixa || 'Não Definida'}</strong> | 
                    Cubagem Un.: <strong style="color:white;">${p.cubagem ? Number(p.cubagem).toFixed(5) : 0} m³</strong> | 
                    Peso Bruto: <strong style="color:white;">${p.pesoBrutoKg || 0} Kg</strong>
                </span>
            </td>
            <td><span style="border:1px solid #555; padding:2px 5px; border-radius:3px; font-size:0.7rem;">${p.unidade || '-'}</span></td>
            <td style="text-align:right;">
                <button class="mark-btn" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px; margin-right:5px;" onclick="editarDimensoesProduto('${p.id_doc}')" title="Vincular Caixa e Dimensões"><i class="fa-solid fa-box"></i></button>
                <button class="mark-btn" style="border-color:#FF3131; color:#FF3131; padding:4px 8px;" onclick="deletarProduto('${p.id_doc}')" title="Apagar SKU"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

// BUSCA VIA CEP (INDIVIDUAL POR LINHA DE ENTREGA)
window.buscarCepBid = async function(el) {
    // Identifica se clicou no botão ou saiu do input
    let cepInput = el.tagName === 'BUTTON' ? el.previousElementSibling : el;
    let cep = cepInput.value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    
    const row = cepInput.closest('.bid-entrega-row');
    row.querySelector('.bid-rua').value = "Buscando satélite...";
    
    try {
        let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        let data = await response.json();
        if (!data.erro) {
            row.querySelector('.bid-rua').value = data.logradouro || '';
            row.querySelector('.bid-bairro').value = data.bairro || '';
            row.querySelector('.bid-cidade').value = data.localidade || '';
            row.querySelector('.bid-uf').value = data.uf || '';
            notify("CEP localizado e preenchido.", "success");
        } else {
            row.querySelector('.bid-rua').value = "";
            notify("CEP não encontrado.", "error");
        }
    } catch (e) { 
        row.querySelector('.bid-rua').value = ""; 
        console.error(e);
    }
}

window.recalcularTotaisBid = function() {
    let tPeso = 0, tPaletes = 0, tValor = 0;
    document.querySelectorAll('.bid-peso-row').forEach(i => tPeso += parseFloat(i.value) || 0);
    document.querySelectorAll('.bid-paletes-row').forEach(i => tPaletes += parseInt(i.value) || 0);
    document.querySelectorAll('.bid-valor-row').forEach(i => tValor += parseFloat(i.value) || 0);
    
    document.getElementById('bid-peso-total').innerText = tPeso.toFixed(2);
    document.getElementById('bid-paletes-total').innerText = tPaletes;
    document.getElementById('bid-valor-total').innerText = tValor.toLocaleString('pt-BR', {minimumFractionDigits:2});
}

window.addBidEntrega = function() {
    const container = document.getElementById('bid-entregas-container');
    const count = container.querySelectorAll('.bid-entrega-row').length;
    if(count >= 10) { notify("Limite máximo de 10 entregas atingido.", "error"); return; }
    
    const div = document.createElement('div');
    div.className = 'bid-entrega-row';
    div.style.cssText = "padding: 15px; background: rgba(0,0,0,0.4); border: 1px solid #444; border-radius: 4px; margin-bottom:10px;";
    div.innerHTML = `
        <h5 style="color:var(--eletra-orange); margin-bottom:10px;">Destino ${count+1}</h5>
        
        <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 10px; margin-bottom: 10px;">
            <input type="text" list="lista-clientes-bid" class="bid-cliente" placeholder="Buscar Cliente (CNPJ/Razão)*" oninput="selecionarClienteBid(this); recalcularLogisticaBid()">
            <div style="display:flex; gap:5px;">
                <input type="text" class="bid-cep" placeholder="CEP" style="width:100%;" onblur="buscarCepBid(this)">
                <button type="button" class="mark-btn" style="padding:0 15px; border-color:var(--eletra-aqua); color:var(--eletra-aqua);" onclick="buscarCepBid(this)" title="Buscar Endereço do CEP"><i class="fa-solid fa-magnifying-glass"></i></button>
            </div>
        </div>

        <div style="display: grid; grid-template-columns: 2fr 1fr 1fr 0.5fr; gap: 10px; margin-bottom: 10px;">
            <input type="text" class="bid-rua" placeholder="Logradouro / Número*">
            <input type="text" class="bid-bairro" placeholder="Bairro*">
            <input type="text" class="bid-cidade" placeholder="Cidade*">
            <input type="text" class="bid-uf" placeholder="UF*" maxlength="2">
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr 1.5fr 2fr; gap: 10px;">
            <input type="number" class="bid-peso-row" placeholder="Peso (Ton)*" step="0.01" oninput="recalcularTotaisBid()">
            <input type="number" class="bid-paletes-row" placeholder="Paletes (Un)*" oninput="recalcularTotaisBid()">
            <input type="number" class="bid-valor-row" placeholder="Valor NF (R$)*" step="0.01" oninput="recalcularTotaisBid()">
            <input type="text" class="bid-nfs-row" placeholder="NFs (ex: 123, 456)*">
        </div>
    `;
    container.appendChild(div);
}

window.recalcularLogisticaBid = function() {
    const todosVeiculos = ['Carreta Baú', 'Carreta Sider', 'Truck', 'Toco', 'VUC', 'Fiorino/Van'];
    let veiculosPermitidos = [...todosVeiculos];
    let aceitaSobreposicao = true;
    let clientesReconhecidos = 0;

    const inputs = document.querySelectorAll('.bid-cliente');
    inputs.forEach(input => {
        const val = input.value.trim().toLowerCase();
        if (!val) return;
        
        const cnpjMatch = val.match(/[\d\.\-\/]+/);
        const termoBusca = cnpjMatch ? cnpjMatch[0] : val;

        const cli = (window.clientesCache || []).find(c => 
            (c.razaoSocial && c.razaoSocial.toLowerCase().includes(termoBusca)) || 
            (c.cnpj && c.cnpj.includes(termoBusca))
        );

        if (cli) {
            clientesReconhecidos++;
            if (cli.veiculosPermitidos && Array.isArray(cli.veiculosPermitidos) && cli.veiculosPermitidos.length > 0) {
                veiculosPermitidos = veiculosPermitidos.filter(v => cli.veiculosPermitidos.includes(v));
            }
            if (cli.aceitaSobreposicao === false || cli.aceitaSobreposicao === 'NÃO' || cli.sobreposicao === 'NÃO') {
                aceitaSobreposicao = false;
            }
        }
    });

    const containerV = document.getElementById('bid-veiculos-calculados');
    const tagContainer = document.getElementById('bid-tags-logistica');
    const hidVeic = document.getElementById('bid-veiculos-hidden');
    const hidSobre = document.getElementById('bid-sobreposicao-hidden');

    if (!containerV) return;

    if (clientesReconhecidos === 0) {
        containerV.innerHTML = todosVeiculos.map(v => `<span class="badge" style="background:#333; color:#aaa; margin-right:5px; margin-bottom:5px;">${v}</span>`).join('');
        hidVeic.value = todosVeiculos.join(',');
        hidSobre.value = 'SIM';
        tagContainer.innerHTML = '';
    } else if (veiculosPermitidos.length === 0) {
        containerV.innerHTML = `<span style="color:#FF3131; font-weight:bold;"><i class="fa-solid fa-triangle-exclamation"></i> Incompatibilidade de Frota!</span>`;
        hidVeic.value = 'ERRO';
    } else {
        containerV.innerHTML = veiculosPermitidos.map(v => `<span class="badge" style="background:#111418; border:1px solid #39FF14; color:#39FF14; margin-right:5px; margin-bottom:5px;">${v} <i class="fa-solid fa-check"></i></span>`).join('');
        hidVeic.value = veiculosPermitidos.join(',');
    }

    if (!aceitaSobreposicao) {
        tagContainer.innerHTML = `<span class="badge" style="background:#FF3131; color:white; font-size:0.75rem;"><i class="fa-solid fa-ban"></i> S/ SOBREPOSIÇÃO</span>`;
        hidSobre.value = 'NÃO';
    } else if (clientesReconhecidos > 0) {
        tagContainer.innerHTML = `<span class="badge" style="background:#333; color:#aaa; font-size:0.75rem;">Aceita Sobreposição</span>`;
        hidSobre.value = 'SIM';
    }
}

window.publicarBid = async function() {
    const origem = document.getElementById('bid-origem').value;
    const data = document.getElementById('bid-data').value;
    const hora = document.getElementById('bid-hora').value;
    
    const veiculosCalc = document.getElementById('bid-veiculos-hidden').value;
    const sobreposicaoCalc = document.getElementById('bid-sobreposicao-hidden').value;
    
    if (veiculosCalc === 'ERRO') {
        notify("Não é possível publicar: Incompatibilidade de veículos na rota.", "error"); return;
    }
    const veiculos = veiculosCalc.split(',');
    
    const entregas = [];
    let pesoTotal = 0, paletesTotal = 0, valorTotal = 0;

    document.querySelectorAll('.bid-entrega-row').forEach(row => {
        const cliente = row.querySelector('.bid-cliente').value.trim();
        
        // Montagem do Endereço Completo
        const rua = row.querySelector('.bid-rua').value.trim();
        const bairro = row.querySelector('.bid-bairro').value.trim();
        const cidade = row.querySelector('.bid-cidade').value.trim();
        const uf = row.querySelector('.bid-uf').value.trim();
        const cep = row.querySelector('.bid-cep').value.trim();
        let endArr = [];
        if(rua) endArr.push(rua);
        if(bairro) endArr.push(bairro);
        if(cidade) endArr.push(cidade);
        if(uf) endArr.push(uf);
        if(cep) endArr.push(`CEP: ${cep}`);
        const enderecoCompleto = endArr.join(', ');

        const peso = parseFloat(row.querySelector('.bid-peso-row').value) || 0;
        const paletes = parseInt(row.querySelector('.bid-paletes-row').value) || 0;
        const valor = parseFloat(row.querySelector('.bid-valor-row').value) || 0;
        
        // Tratamento da String de Notas Fiscais (Converte vírgula para Ponto e Vírgula)
        let nfsRaw = row.querySelector('.bid-nfs-row').value.trim();
        let nfsFormatado = nfsRaw.replace(/,/g, ';').split(';').map(n => n.trim()).filter(n=>n).join('; ');

        if(cliente && enderecoCompleto && peso && paletes && valor && nfsFormatado) {
            entregas.push({ cliente, endereco: enderecoCompleto, peso, paletes, valor, nfs: nfsFormatado });
            pesoTotal += peso; paletesTotal += paletes; valorTotal += valor;
        }
    });

    if(!data || !hora || entregas.length === 0) { 
        notify("Preencha a data e garanta que todas as linhas de entrega têm os dados completos (incluindo NFs).", "error"); 
        return; 
    }

    const payload = {
        origem, dataColeta: data, horaColeta: hora, 
        pesoTotal, paletesTotal, valorTotal, 
        veiculos, sobreposicao: sobreposicaoCalc, entregas,
        status: 'ABERTA', criadoPor: CURRENT_USER.id, dataCriacao: new Date().toISOString()
    };

    try {
        await db.collection('bids').add(payload);
        await window.dispatchSmartNotification(`NOVA CARGA NO MURAL: Coleta em ${origem}`, 'BID_MURAL', 'NOVA_OFERTA', CURRENT_USER.id);
        notify("Oferta publicada no Mural!", "success");
    } catch(e) { notify("Erro ao publicar.", "error"); console.error(e); }
}

// Funções de Lance mantidas
window.abrirModalLance = function(bidId, origem, infoDestino) {
    const valor = prompt(`DAR LANCE PARA A CARGA:\n${origem} -> ${infoDestino}\n\nInforme o valor do frete (R$):`);
    if (!valor || isNaN(valor.replace(',','.'))) return;
    const sla = prompt(`Qual o prazo de entrega (SLA em dias) para esta carga?`);
    if (!sla) return;
    if (confirm(`Confirmar lance de R$ ${valor} com SLA de ${sla} dias?`)) { submeterLance(bidId, parseFloat(valor.replace(',','.')), sla); }
}

async function submeterLance(bidId, valor, sla) {
    try {
        const userDoc = await db.collection('usuarios').doc(CURRENT_USER.id).get();
        const transportadoraNome = userDoc.data().nomeEmpresa || CURRENT_USER.name;
        await db.collection('bid_lances').add({
            bidId, transpId: CURRENT_USER.id, transpNome: transportadoraNome,
            valorR$: valor, slaDias: sla, dataLance: new Date().toISOString()
        });
        notify("Lance submetido! O cliente avaliará em breve.", "success");
        await window.dispatchSmartNotification(`Novo lance recebido. Empresa: ${transportadoraNome}.`, 'BID_INTERNO', 'NOVO_LANCE', null);
    } catch(e) { notify("Erro ao submeter lance.", "error"); }
}

window.analisarLances = async function(bidId) {
    try {
        const snap = await db.collection('bid_lances').where('bidId', '==', bidId).get();
        if (snap.empty) { notify("Nenhum lance recebido ainda.", "info"); return; }
        let lances = snap.docs.map(d => ({ id_lance: d.id, ...d.data() }));
        lances.sort((a, b) => a.valorR$ - b.valorR$);

        let rankingText = "RANKING DE LANCES (Do menor para o maior):\n\n";
        lances.forEach((l, i) => { rankingText += `${i+1}º Lugar: ${l.transpNome}\n   Valor: R$ ${l.valorR$.toLocaleString('pt-BR')} | SLA: ${l.slaDias} dias\n\n`; });
        rankingText += "Deseja APROVAR o lance em 1º lugar?";
        if (confirm(rankingText)) { aprovarBid(bidId, lances[0]); }
    } catch(e) { console.error(e); }
}

async function aprovarBid(bidId, lanceVencedor) {
    try {
        await db.collection('bids').doc(bidId).update({
            status: 'FECHADA', vencedorId: lanceVencedor.transpId,
            vencedorNome: lanceVencedor.transpNome, valorFechado: lanceVencedor.valorR$
        });
        await window.dispatchSmartNotification(`Sua empresa venceu o BID! Valor Aprovado: R$ ${lanceVencedor.valorR$}. Prepare a coleta.`, 'GERAL', 'BID_VENCEDOR', lanceVencedor.transpId);
        notify("Oferta fechada com sucesso! Vencedor notificado.", "success");
    } catch(e) { notify("Erro ao aprovar.", "error"); }
}

window.salvarProduto = async function() {
    const cod = document.getElementById('p-cod').value.trim();
    const desc = document.getElementById('p-desc').value.trim();
    const peso = document.getElementById('p-peso').value;
    const largura = document.getElementById('p-largura').value;
    const altura = document.getElementById('p-altura').value;
    const profundidade = document.getElementById('p-profundidade').value;
    let cub = document.getElementById('p-cubagem').value;

    if(!cod || !desc || !peso || !largura || !altura || !profundidade) {
        notify("Código, Descrição, Peso e dimensões são obrigatórios.", "error"); return;
    }

    if(!cub) {
        cub = (((parseFloat(largura) || 0) * (parseFloat(altura) || 0) * (parseFloat(profundidade) || 0)) / 1000000000).toFixed(4);
    }

    const payload = {
        codigo: cod,
        descricao: desc,
        categoria: document.getElementById('p-cat').value,
        ncm: document.getElementById('p-ncm').value,
        pesoBrutoKg: parseFloat(peso),
        larguraMm: parseInt(largura) || 0,
        alturaMm: parseInt(altura) || 0,
        profundidadeMm: parseInt(profundidade) || 0,
        cubagem: parseFloat(cub),
        timestamp: new Date().toISOString()
    };
    
    await db.collection('produtos').add(payload);
    notify("Produto catalogado!");
    renderProduto(document.getElementById('workspace'));
}

window.deletarProduto = async function(id) {
    if(!confirm("Atenção: Tem certeza que deseja apagar este material do catálogo?")) return;
    await db.collection('produtos').doc(id).delete();
    notify("SKU removido com sucesso.");
    renderProduto(document.getElementById('workspace'));
}

window.toggleNotifPanel = function() {
    const p = document.getElementById('notif-panel');
    if(p) p.style.display = p.style.display === 'none' ? 'block' : 'none';
}

window.markNotifRead = async function(id, event) {
    event.stopPropagation();
    await db.collection('notificacoes').doc(id).update({read: true});
}

// --- FUNÇÕES AUXILIARES DE FORMATAÇÃO E BUSCA ---
window.formatarCnpjCpf = function(v) {
    if (!v) return '-';
    v = v.replace(/\D/g, "");
    if (v.length === 11) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    if (v.length === 14) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
    return v;
}

window.buscarCEP = async function() {
    let cep = document.getElementById('c-cep').value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    
    document.getElementById('c-endereco').value = "Buscando...";
    try {
        let response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        let data = await response.json();
        if (!data.erro) {
            document.getElementById('c-endereco').value = data.logradouro || '';
            document.getElementById('c-bairro').value = data.bairro || '';
            document.getElementById('c-cidade').value = data.localidade || '';
            document.getElementById('c-uf').value = data.uf || '';
            gerarEnderecoCompleto();
            notify("Endereço preenchido automaticamente!", "success");
        } else {
            document.getElementById('c-endereco').value = "";
            notify("CEP não encontrado.", "error");
        }
    } catch (e) { console.error(e); document.getElementById('c-endereco').value = ""; }
}

// O MOTOR DE BUSCA (A ser adicionado logo após o renderCliente)
window.pesquisarClienteMotor = function() {
    const termo = document.getElementById('busca-cli').value.toLowerCase().trim();
    const tbody = document.getElementById('cli-tbody');
    
    // GUARDIÃO: Se a memória não carregou ainda, ignora a digitação para não dar erro
    if (!window.clientesCacheEdit || !Array.isArray(window.clientesCacheEdit)) return;

    if(termo.length < 2) {
        // Se apagou a busca, volta a mostrar os primeiros 50 da cache original
        tbody.innerHTML = window.gerarLinhasTabelaClientes(window.clientesCacheEdit.slice(0, 50));
        return;
    }
    
    // Filtra na memória JS (Super rápido e não trava o DOM)
    const filtrados = window.clientesCacheEdit.filter(c => {
        return (c.razaoSocial && c.razaoSocial.toLowerCase().includes(termo)) ||
               (c.nomeFantasia && c.nomeFantasia.toLowerCase().includes(termo)) ||
               (c.cnpj && c.cnpj.includes(termo)) ||
               (c.cidade && c.cidade.toLowerCase().includes(termo));
    });
    
    // Renderiza apenas até 50 dos filtrados no HTML
    tbody.innerHTML = window.gerarLinhasTabelaClientes(filtrados.slice(0, 50));
}

window.gerarEnderecoCompleto = function() {
    const end = document.getElementById('c-endereco').value.trim();
    const bairro = document.getElementById('c-bairro').value.trim();
    const cid = document.getElementById('c-cidade').value.trim();
    const uf = document.getElementById('c-uf').value.trim();
    const cep = document.getElementById('c-cep').value.trim();
    
    let arr = [];
    if(end) arr.push(end);
    if(bairro) arr.push(bairro);
    if(cid) arr.push(cid);
    if(uf) arr.push(uf);
    if(cep) arr.push(`CEP: ${cep}`);
    
    document.getElementById('c-endcompleto').value = arr.join(', ');
}

window.salvarCliente = async function() {
    const id = document.getElementById('c-id').value;
    const cnpj = document.getElementById('c-cnpj').value.replace(/\D/g, '');
    const razao = document.getElementById('c-razao').value.trim();
    
    if(!cnpj || !razao) { notify("CNPJ e Razão Social são obrigatórios.", "error"); return; }
    const veiculosPermitidos = Array.from(document.querySelectorAll('.cli-veic-chk:checked')).map(cb => cb.value);

    const payload = { 
        cnpj: cnpj, razaoSocial: razao, nomeFantasia: document.getElementById('c-fantasia').value.trim(),
        endereco: document.getElementById('c-endereco').value.trim(), bairro: document.getElementById('c-bairro').value.trim(),
        cidade: document.getElementById('c-cidade').value.trim(), uf: document.getElementById('c-uf').value.trim().toUpperCase(),
        cep: document.getElementById('c-cep').value.trim(), enderecoCompleto: document.getElementById('c-endcompleto').value.trim(),
        veiculosPermitidos: veiculosPermitidos, 
        aceitaSobreposicao: document.getElementById('c-sobreposicao').value,
        dimensaoPalete: document.getElementById('c-palete').value,
        exigeAgendamento: document.getElementById('c-agendamento').value, 
        janelaInicio: document.getElementById('c-janela-inicio').value,
        janelaFim: document.getElementById('c-janela-fim').value,
        linkPortal: document.getElementById('c-link').value.trim(),
        emailsContato: document.getElementById('c-email').value.trim(),
        telefonesContato: document.getElementById('c-telefone').value.trim(),
        observacoes: document.getElementById('c-obs').value.trim(),
        atualizadoEm: new Date().toISOString() 
    };
    
    try {
        if (id) { await db.collection('clientes').doc(id).update(payload); notify("Cadastro atualizado!", "success"); } 
        else { await db.collection('clientes').doc().set(payload); notify("Novo ponto de entrega catalogado!", "success"); }
        renderCliente(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao salvar.", "error"); }
}

window.editarCliente = function(id) {
    const c = window.clientesCacheEdit.find(x => x.id_doc === id);
    if(!c) return;
    
    document.getElementById('c-id').value = c.id_doc;
    document.getElementById('c-cnpj').value = formatarCnpjCpf(c.cnpj || '');
    document.getElementById('c-razao').value = c.razaoSocial || '';
    document.getElementById('c-fantasia').value = c.nomeFantasia || '';
    document.getElementById('c-endereco').value = c.endereco || '';
    document.getElementById('c-bairro').value = c.bairro || '';
    document.getElementById('c-cidade').value = c.cidade || '';
    document.getElementById('c-uf').value = c.uf || '';
    document.getElementById('c-cep').value = c.cep || '';
    document.getElementById('c-endcompleto').value = c.enderecoCompleto || '';

    // Aba 2 (Matriz)
    document.querySelectorAll('.cli-veic-chk').forEach(chk => { chk.checked = c.veiculosPermitidos && c.veiculosPermitidos.includes(chk.value); });
    document.getElementById('c-sobreposicao').value = c.aceitaSobreposicao || 'SIM';
    document.getElementById('c-palete').value = c.dimensaoPalete || '1000x1200x970';
    document.getElementById('c-agendamento').value = c.exigeAgendamento || 'NÃO';
    document.getElementById('c-janela-inicio').value = c.janelaInicio || '';
    document.getElementById('c-janela-fim').value = c.janelaFim || '';
    document.getElementById('c-link').value = c.linkPortal || '';
    document.getElementById('c-email').value = c.emailsContato || '';
    document.getElementById('c-telefone').value = c.telefonesContato || '';
    document.getElementById('c-obs').value = c.observacoes || '';
    switchTab('cli-base');
}

// INTEGRAÇÃO OPEN-SOURCE (NOMINATIM / OSRM)
window.carregarClienteParaGeo = function(input) {
    const val = input.value.trim().toLowerCase();
    if (!val || !window.clientesCacheEdit) return;

    const cnpjMatch = val.match(/[\d\.\-\/]+/);
    const termoBusca = cnpjMatch ? cnpjMatch[0] : val;

    const cli = window.clientesCacheEdit.find(c => 
        (c.razaoSocial && c.razaoSocial.toLowerCase().includes(termoBusca)) || 
        (c.cnpj && c.cnpj.includes(termoBusca))
    );

    if (cli) {
        document.getElementById('geo-cliente-id').value = cli.id_doc;
        // Monta a string ideal para o Nominatim (OSRM) achar fácil
        document.getElementById('geo-query').value = `${cli.endereco}, ${cli.cidade}, ${cli.uf}, Brazil`;
        notify("Cliente carregado. Clique em Mapear para validar.", "info");
    }
}

window.validarGeolocalizacao = async function() {
    const query = document.getElementById('geo-query').value.trim();
    if (!query) { notify("Selecione um cliente para gerar o endereço base.", "error"); return; }
    
    document.getElementById('geo-resultados').style.display = 'block';
    document.getElementById('geo-address').innerText = "Processando satélite via OSRM...";
    document.getElementById('geo-lat').value = "...";
    document.getElementById('geo-lon').value = "...";

    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`);
        const data = await response.json();

        if (data && data.length > 0) {
            const result = data[0];
            document.getElementById('geo-address').innerText = result.display_name;
            document.getElementById('geo-lat').value = parseFloat(result.lat).toFixed(6);
            document.getElementById('geo-lon').value = parseFloat(result.lon).toFixed(6);
            notify("Coordenadas geográficas capturadas com sucesso!", "success");
        } else {
            document.getElementById('geo-address').innerText = "Endereço não localizado. Tente remover o número da rua.";
            document.getElementById('geo-lat').value = "";
            document.getElementById('geo-lon').value = "";
            notify("Não foi possível geocodificar o local exato.", "error");
        }
    } catch (e) {
        console.error("Erro no Geocoding:", e);
        notify("Falha na comunicação com o servidor de mapas.", "error");
    }
}

window.salvarCoordenadasCliente = async function() {
    const id = document.getElementById('geo-cliente-id').value;
    const lat = document.getElementById('geo-lat').value;
    const lon = document.getElementById('geo-lon').value;

    if (!id || !lat || !lon) { notify("Realize o mapeamento antes de salvar.", "error"); return; }
    
    try {
        await db.collection('clientes').doc(id).update({
            lat: lat,
            lng: lon,
            geolocalizadoEm: new Date().toISOString()
        });
        notify("Coordenadas salvas no banco de dados do Cliente!", "success");
        
        // Atualiza a cache local
        const index = window.clientesCacheEdit.findIndex(c => c.id_doc === id);
        if (index > -1) {
            window.clientesCacheEdit[index].lat = lat;
            window.clientesCacheEdit[index].lng = lon;
        }
    } catch (e) {
        notify("Erro ao gravar coordenadas.", "error");
    }
}

// --- MOTOR DE GEOCODIFICAÇÃO (VALIDAÇÃO DE COORDENADAS) ---
window.getLatLngFromAddress = async function(enderecoStr) {
    try {
        // INSERÇÃO: Delay de segurança para não tomar IP Ban em importações em lote
        await new Promise(resolve => setTimeout(resolve, 1000)); 
        // INSERÇÃO: Adição de Headers (User-Agent) exigidos pelas políticas do Nominatim
        let res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(enderecoStr)}&limit=1`, {
            headers: {
                'Accept-Language': 'pt-BR',
                'User-Agent': 'EletraLogTMS/1.0 (contato corporativo interno)'
            }
        });
        let data = await res.json();
        if(data && data.length > 0) {
            return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
        }
    } catch(e) { console.error("Erro no Geocode:", e); }
    return null; // Retorna null se o endereço for inválido/não encontrado
}

window.limparFormularioCarga = function() {
    if(document.getElementById('cp-edit-id')) {
        document.getElementById('cp-edit-id').value = '';
        document.getElementById('cp-edit-id').dataset.status = '';
        document.getElementById('cp-form-title').innerHTML = `<i class="fa-solid fa-truck-ramp-box"></i> Formulário de Solicitação de Coleta`;
        document.getElementById('cp-forn-cnpj').value = '';
        document.getElementById('cp-forn-nome').value = '';
        document.getElementById('cp-cep-origem').value = '';
        document.getElementById('cp-rua-origem').value = '';
        document.getElementById('cp-num-origem').value = '';
        if (document.getElementById('cp-comp-origem')) document.getElementById('cp-comp-origem').value = '';
        document.getElementById('cp-bairro-origem').value = '';
        document.getElementById('cp-cidade-origem').value = '';
        document.getElementById('cp-uf-origem').value = '';
        document.getElementById('cp-contato-nome').value = '';
        document.getElementById('cp-contato-tel').value = '';
        document.getElementById('cp-contato-email').value = '';
        document.getElementById('cp-qtd').value = '';
        document.getElementById('cp-peso').value = '';
        if (document.getElementById('cp-dimensoes')) document.getElementById('cp-dimensoes').value = '';
        if (document.getElementById('cp-dim-c')) document.getElementById('cp-dim-c').value = '';
        if (document.getElementById('cp-dim-l')) document.getElementById('cp-dim-l').value = '';
        if (document.getElementById('cp-dim-a')) document.getElementById('cp-dim-a').value = '';
        document.getElementById('cp-valor').value = '';
        document.getElementById('cp-obs').value = '';
        
        const btn = document.getElementById('btn-salvar-cp');
        btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> ENVIAR SOLICITAÇÃO`;
        btn.style.borderColor = 'var(--eletra-orange)';
        btn.style.color = 'var(--eletra-orange)';
        btn.disabled = false;
    }
}

// ==========================================
// O MOTOR DE IMPORTAÇÃO HEURÍSTICA DE CSV
// ==========================================
window.importarCSVClientes = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function(e) {
        const text = e.target.result;
        const lines = text.split('\n');
        if (lines.length < 2) { notify("O CSV parece vazio.", "error"); return; }
        let batchArray = [db.batch()];
        let count = 0;
        let currentBatchIndex = 0;
        // Função interna de Engenharia Reversa (Desmembra a string de Endereço Alternativo)
        function parseEnderecoAlternativo(fullText) {
            let res = { endereco: '', bairro: '', municipio: '', uf: '', cep: '' };
            if (!fullText) return res;
            // 1. Caça ao CEP (Qualquer lugar da string)
            const cepMatch = fullText.match(/\b\d{5}-?\d{3}\b/);
            if (cepMatch) { 
                res.cep = cepMatch[0]; 
                fullText = fullText.replace(cepMatch[0], '').replace(/CEP:?/i, '').trim(); 
            }
            // 2. Caça à UF (Procura as siglas exatas dos estados cercadas por espaços/vírgulas)
            const ufs = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
            const ufRegex = new RegExp(`\\b(${ufs.join('|')})\\b`, 'i');
            const ufMatch = fullText.match(ufRegex);
            if (ufMatch) { 
                res.uf = ufMatch[1].toUpperCase(); 
                fullText = fullText.replace(new RegExp(`\\s*-\\s*${res.uf}\\b|\\b${res.uf}\\b`, 'i'), '').trim(); 
            }
            // Limpa sujos e separadores esquecidos
            fullText = fullText.replace(/[\s,\-]+$/, '').replace(/\s+/g, ' ');
            // 3. Tenta quebrar por vírgulas o que sobrou (Rua, Bairro, Cidade)
            let parts = fullText.split(',').map(p => p.trim()).filter(p => p);
            if (parts.length === 1) {
                res.endereco = parts[0];
            } else if (parts.length === 2) {
                res.endereco = parts[0]; res.municipio = parts[1];
            } else {
                // Assume que o último bloco é a Cidade, o penúltimo é o Bairro, e o resto é a Rua
                res.municipio = parts.pop();
                res.bairro = parts.pop();
                res.endereco = parts.join(', '); 
            }
            return res;
        }
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            let data = lines[i].split(';'); 
            let cnpj = data[0] ? data[0].replace(/\D/g, '') : '';
            if(!cnpj) continue;
            let nome = data[3] ? data[3].trim() : '';
            let fantasiaBase = data[4] ? data[4].trim() : nome;
            // DADOS PRINCIPAIS (A MATRIZ)
            let end = data[5] ? data[5].trim() : '';
            let bairro = data[6] ? data[6].trim() : '';
            let cep = data[7] ? data[7].trim() : '';
            let uf = data[8] ? data[8].trim().toUpperCase() : '';
            let mun = data[9] ? data[9].trim() : '';
            let endCompletoArr = [];
            if(end) endCompletoArr.push(end);
            if(bairro) endCompletoArr.push(bairro);
            if(mun) endCompletoArr.push(mun);
            if(uf) endCompletoArr.push(uf);
            if(cep) endCompletoArr.push(`CEP: ${cep}`);
            let endCompleto = endCompletoArr.join(', ');
            // REGISTO 1: A MATRIZ
            const docRef1 = db.collection('clientes').doc(); // Auto-ID para aceitar mesmos CNPJs
            batchArray[currentBatchIndex].set(docRef1, {
                cnpj: cnpj, razaoSocial: nome, nomeFantasia: fantasiaBase,
                endereco: end, bairro: bairro, cidade: mun, uf: uf, cep: cep,
                enderecoCompleto: endCompleto,
                veiculosPermitidos: ['Carreta Baú', 'Carreta Sider', 'Truck', 'Toco', 'VUC', 'Fiorino/Van'],
                aceitaSobreposicao: 'SIM', atualizadoEm: new Date().toISOString()
            });
            count++;
            if (count % 490 === 0) { currentBatchIndex++; batchArray.push(db.batch()); }
            // REGISTOS FILIAIS (Colunas de 17 a 20)
            const colsAlt = [17, 18, 19, 20];
            colsAlt.forEach((colIdx, j) => {
                let endAltStr = data[colIdx] ? data[colIdx].trim() : '';
                if (endAltStr) {
                    let parsed = parseEnderecoAlternativo(endAltStr);
                    const docRefAlt = db.collection('clientes').doc(); 
                    batchArray[currentBatchIndex].set(docRefAlt, {
                        cnpj: cnpj, razaoSocial: nome, 
                        nomeFantasia: `${fantasiaBase} (End ${j + 2})`,
                        endereco: parsed.endereco || endAltStr,
                        bairro: parsed.bairro, cidade: parsed.municipio, uf: parsed.uf, cep: parsed.cep,
                        enderecoCompleto: endAltStr, // Guarda o texto puro do Excel por segurança
                        veiculosPermitidos: ['Carreta Baú', 'Carreta Sider', 'Truck', 'Toco', 'VUC', 'Fiorino/Van'],
                        aceitaSobreposicao: 'SIM', atualizadoEm: new Date().toISOString()
                    });
                    count++;
                    if (count % 490 === 0) { currentBatchIndex++; batchArray.push(db.batch()); }
                }
            });
        }
        try {
            document.getElementById('workspace').innerHTML = `<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Desmembrando endereços e salvando no Firebase...</div>`;
            for (let b of batchArray) { await b.commit(); }
            notify(`Sucesso! ${count} localidades registadas a partir do CSV.`, "success");
            renderCliente(document.getElementById('workspace'));
        } catch (error) {
            console.error("Erro na importação em lote:", error);
            notify("Erro ao gravar clientes.", "error");
        }
    };
    reader.readAsText(file, 'latin1'); // Usa latin1 para respeitar a acentuação do Excel em português
    event.target.value = ''; 
}

// [ELETRA] Abre a lista de quem quer fazer a viagem
window.abrirModalAlocacao = function(oe) {
    document.getElementById('aloc-oe-id').innerText = oe.oeID;
    let listaHtml = '';
    
    if(oe.interessados && oe.interessados.length > 0) {
        listaHtml = oe.interessados.map(i => `
            <div style="background:#0B0E11; padding:15px; border-radius:5px; border:1px solid #333; display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <strong style="color:var(--eletra-aqua); font-size:1rem;">${i.nome}</strong><br>
                    <span style="font-size:0.75rem; color:#aaa;">Veículo Oferecido: ${i.veiculo}</span><br>
                    <span style="font-size:0.65rem; color:#666;">Aceite em: ${new Date(i.data).toLocaleString('pt-BR')}</span>
                </div>
                <button class="mark-btn apply" style="border-color:#39FF14; color:#39FF14; font-size:0.75rem;" onclick="alocarTransportadora('${oe.id_doc}', '${i.id}', '${i.nome}', '${i.veiculo}', '${oe.pedidosInbound.join(',')}')">
                    <i class="fa-solid fa-check-double"></i> ALOCAR
                </button>
            </div>
        `).join('');
    } else {
        listaHtml = '<p style="color:#888;">Nenhuma transportadora na fila ainda.</p>';
    }
    
    document.getElementById('lista-interessados').innerHTML = listaHtml;
    document.getElementById('modal-alocacao').style.display = 'flex';
}

// [ELETRA] Bate o martelo e aloca a carga, enviando para o Monitor da Doca!
window.alocarTransportadora = async function(id_oe_doc, transpId, transpNome, veiculo, pedidosStr) {
    if(!confirm(`Confirma a alocação do frete para: ${transpNome}?`)) return;

    // 1. Atualiza a O.E.
    await db.collection('ordens_embarque_inbound').doc(id_oe_doc).update({
        status: 'ALOCADA',
        transportadoraAlocada: { id: transpId, nome: transpNome, veiculo: veiculo }
    });

    // 2. Transfere os pedidos originais para a Doca (Monitor)
    const pedidosIds = pedidosStr.split(',');
    for (let pedId of pedidosIds) {
        await StorageManager.updatePedidoInbound(pedId, { 
            status: 'COLETA AGENDADA',
            transportadoraNome: transpNome,
            veiculoPlaca: veiculo
        });
        window.dispatchSmartNotification(`Sua carga foi alocada para o parceiro ${transpNome}.`, 'STATUS', 'INBOUND', null);
    }

    notify(`Frete alocado com sucesso! A carga já está no Monitor da Doca.`, "success");
    document.getElementById('modal-alocacao').style.display = 'none';
    renderOrdensEmbarque(document.getElementById('workspace'));
}

window.autoFillClienteOutbound = function(input) {
    if(!window.clientesCache) return;
    const valorDigitado = input.value.toUpperCase();
    const clienteEncontrado = window.clientesCache.find(c => c.razao && c.razao.toUpperCase() === valorDigitado);
    if (clienteEncontrado) {
        document.getElementById('out-uf').value = clienteEncontrado.uf;
        if (clienteEncontrado.restricoes) {
            const r = clienteEncontrado.restricoes;
            notify(`RESTRIÇÃO ${clienteEncontrado.uf}: Horário: ${r.horario}. Carreta: ${r.carretaBau}. Caminhão: ${r.truck}.`, "info");
        }
    } else {
        document.getElementById('out-uf').value = '';
    }
}

let transportadorasCache = [];

async function carregarDropdownTransportadoras() {
    transportadorasCache = await StorageManager.getTransportadoras();
    
    let dataListCnpj = document.getElementById('lista-transportadoras-cnpj');
    if (!dataListCnpj) {
        dataListCnpj = document.createElement('datalist');
        dataListCnpj.id = 'lista-transportadoras-cnpj';
        document.body.appendChild(dataListCnpj);
    }
    dataListCnpj.innerHTML = transportadorasCache.map(t => `<option value="${t.cnpj}">${t.razao}</option>`).join('');
    
    let dataListNome = document.getElementById('lista-transportadoras-nome');
    if (!dataListNome) {
        dataListNome = document.createElement('datalist');
        dataListNome.id = 'lista-transportadoras-nome';
        document.body.appendChild(dataListNome);
    }
    dataListNome.innerHTML = transportadorasCache.map(t => `<option value="${t.razao}">${t.cnpj}</option>`).join('');
}

window.autoFillTransportadora = function(inputElement, tipoBusca) {
    const valorDigitado = inputElement.value.trim().toUpperCase();
    const rawDigitado = inputElement.value.replace(/\D/g, '');
    const campoNome = document.getElementById('input-transp');
    const campoCnpj = document.getElementById('input-cnpj-transp');
    
    let transportadoraEncontrada = null;
    if (tipoBusca === 'cnpj' && rawDigitado.length >= 11) {
        transportadoraEncontrada = transportadorasCache.find(t => t.cnpj === rawDigitado);
        if (transportadoraEncontrada) campoNome.value = transportadoraEncontrada.razao;
    } else if (tipoBusca === 'nome' && valorDigitado.length > 3) {
        transportadoraEncontrada = transportadorasCache.find(t => t.razao && t.razao.toUpperCase() === valorDigitado);
        if (transportadoraEncontrada) {
            campoCnpj.value = transportadoraEncontrada.cnpj;
            applyCpfCnpjMask(campoCnpj);
        }
    }
}

// -----------------------------------------------------
// MOTOR DE IMPORTAÇÃO INTELIGENTE (CSV DO DIÁRIO)
// -----------------------------------------------------
window.triggerImportacaoLogTransporte = function() {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.csv';
    input.onchange = e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async function(event) { await processarCSVExpedicao(event.target.result); };
        reader.readAsText(file, 'ISO-8859-1');
    };
    input.click();
}

window.processarCSVExpedicao = async function(csvText) {
    notify("Agrupando dados da planilha...", "info");
    const lines = csvText.split('\n');
    let viagensMap = {};
    for(let i=1; i<lines.length; i++) {
        let cols = lines[i].split(';');
        if(cols.length < 10) cols = lines[i].split(',');
        if(cols.length < 10) continue; 
        let placa = cols[2] ? cols[2].trim() : '';
        let cliente = cols[3] ? cols[3].trim() : '';
        let cidade = cols[4] ? cols[4].trim() : '';
        let estado = cols[5] ? cols[5].trim() : '';
        let nf = cols[12] ? cols[12].trim() : '';
        let transportadora = cols[14] ? cols[14].trim() : 'NÃO INFORMADA';
        if(!nf || !cliente) continue;
        let chaveViagem = placa !== '' ? placa : 'SEM_PLACA_' + transportadora + '_' + i;
        if(!viagensMap[chaveViagem]) {
            viagensMap[chaveViagem] = {
                transportadora: transportadora, placa: placa, motorista: '',
                statusTracking: placa ? 'AGUARDANDO INÍCIO' : 'INCOMPLETA',
                dataCriacao: new Date().toISOString(), criadoPor: 'Importação CSV',
                paradasRaw: {}
            };
        }
        let chaveParada = `${cliente}_${cidade}_${estado}`;
        if(!viagensMap[chaveViagem].paradasRaw[chaveParada]) {
            viagensMap[chaveViagem].paradasRaw[chaveParada] = { cliente: cliente, cidade: cidade, estado: estado, cargas: [] };
        }
        viagensMap[chaveViagem].paradasRaw[chaveParada].cargas.push({
            ped: cols[1] ? cols[1].trim() : '',
            of: cols[7] ? cols[7].trim() : '',
            lote: cols[8] ? cols[8].trim() : '',
            qtd: cols[9] ? cols[9].trim() : '',
            valor: cols[13] ? cols[13].trim() : '',
            nf: nf
        });
    }
    let inseridos = 0;
    for(let key in viagensMap) {
        let vData = viagensMap[key];
        vData.paradas = Object.values(vData.paradasRaw); // Converte dict de paradas para array
        delete vData.paradasRaw;
        if(vData.paradas.length > 0) {
            await db.collection('viagens').add(vData);
            inseridos++;
        }
    }
    notify(`${inseridos} viagens criadas com sucesso a partir do arquivo!`, "success");
    renderViagens(document.getElementById('workspace'));
}

window.manifestarInteresseOE = async function(id_doc) {
    const veiculoPlaca = prompt("Por favor, informe a Placa ou o Tipo exato do Veículo que você tem disponível:");
    if(!veiculoPlaca) return;
    const interesse = {
        id: CURRENT_USER.id,
        nome: CURRENT_USER.name,
        veiculo: veiculoPlaca,
        data: new Date().toISOString()
    };
    await db.collection('ordens_embarque_inbound').doc(id_doc).update({
        status: 'AGUARDANDO ALOCAÇÃO',
        interessados: firebase.firestore.FieldValue.arrayUnion(interesse)
    });
    notify("Sua disponibilidade foi enviada para a Eletra!", "success");
    renderOrdensEmbarque(document.getElementById('workspace'));
}

window.buscarCEP = async function(cep) {
    let v = cep.replace(/\D/g, '');
    if(v.length === 8) {
        try {
            let r = await fetch(`https://viacep.com.br/ws/${v}/json/`);
            let d = await r.json();
            if(!d.erro) {
                document.getElementById('out-endereco').value = `${d.logradouro}, ${d.bairro}`;
                document.getElementById('out-cidade').value = `${d.localidade} - ${d.uf}`;
            }
        } catch(e) { console.error("Erro CEP", e); }
    }
}

window.maskCurrency = function(i) {
    let v = i.value.replace(/\D/g, '');
    v = (v/100).toFixed(2).replace(".", ",");
    v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
    i.value = "R$ " + v;
}

window.clientesBaseData = [];
window.carregarDropdownClientes = async function() {
    try {
        let snap = await db.collection('clientes').get(); 
        if (snap.empty) return; 
        let dCnpj = document.getElementById('lista-clientes-cnpj');
        if (!dCnpj) {
            dCnpj = document.createElement('datalist');
            dCnpj.id = 'lista-clientes-cnpj';
            document.body.appendChild(dCnpj);
        }
        let dNome = document.getElementById('lista-clientes-nome');
        if (!dNome) {
            dNome = document.createElement('datalist');
            dNome.id = 'lista-clientes-nome';
            document.body.appendChild(dNome);
        }
        let dFant = document.getElementById('lista-clientes-fantasia');
        if (!dFant) {
            dFant = document.createElement('datalist');
            dFant.id = 'lista-clientes-fantasia';
            document.body.appendChild(dFant);
        }
        // VARIÁVEIS DE MEMÓRIA: Montamos o texto ocultamente para não travar o Chrome
        let htmlCnpj = '';
        let htmlNome = '';
        let htmlFant = '';
        window.clientesBaseData = [];
        snap.forEach(doc => {
            let c = doc.data();
            window.clientesBaseData.push(c);
            if(c.cnpj) htmlCnpj += `<option value="${c.cnpj}">${c.razaoSocial}</option>`;
            if(c.razaoSocial) htmlNome += `<option value="${c.razaoSocial}">${c.cnpj}</option>`;
            if(c.nomeFantasia) htmlFant += `<option value="${c.nomeFantasia}">${c.razaoSocial}</option>`;
        });
        // DESENHA NA TELA DE UMA SÓ VEZ: (Isto tira todo o peso do processador)
        dCnpj.innerHTML = htmlCnpj;
        dNome.innerHTML = htmlNome;
        dFant.innerHTML = htmlFant;
    } catch(e) { 
        console.error("Erro autocomplete:", e); 
    }
}

window.itinerariosOrigemData = [];
window.carregarDropdownOrigemItinerarios = async function() {
    try {
        let snap = await db.collection('itinerarios').get();
        if (snap.empty) return;

        let dOrigem = document.getElementById('lista-origens-itinerarios');
        if (!dOrigem) return;

        let html = '';
        window.itinerariosOrigemData = [];
        snap.forEach(doc => {
            let i = doc.data();
            if (i.origem && i.origem.cidadeUF) {
                const key = `${(i.origem.cep || '').replace(/\D/g, '')}_${i.origem.cidadeUF}`;
                if (!window.itinerariosOrigemData.find(orig => orig.key === key)) {
                    window.itinerariosOrigemData.push({ key, origem: i.origem });
                    html += `<option value="${i.origem.cidadeUF}">CEP ${i.origem.cep || ''}</option>`;
                }
            }
        });
        dOrigem.innerHTML = html;
    } catch(e) {
        console.error("Erro carregar origens de itinerários:", e);
    }
}

window.autoFillCliente = function(i, type) {
    let v = i.value.trim();
    let field = type === 'nome' ? 'razaoSocial' : type === 'fantasia' ? 'nomeFantasia' : type;
    let m = window.clientesBaseData.find(c => c[field] === v);
    if(m) {
        document.getElementById('out-cnpj').value = m.cnpj || '';
        document.getElementById('out-cliente').value = m.razaoSocial || '';
        document.getElementById('out-fantasia').value = m.nomeFantasia || m.fantasia || '';
        if(m.cep) { document.getElementById('out-cep').value = m.cep; buscarCEP(m.cep); }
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

    const dimensoesInput = document.getElementById('cp-dimensoes');
    if (dimensoesInput && p.larguraMm && p.alturaMm && p.profundidadeMm) {
        const largura = (parseFloat(p.larguraMm) / 1000).toFixed(2);
        const altura = (parseFloat(p.alturaMm) / 1000).toFixed(2);
        const profundidade = (parseFloat(p.profundidadeMm) / 1000).toFixed(2);
        dimensoesInput.value = `${largura} x ${altura} x ${profundidade}`;
    } else if (dimensoesInput && p.cubagem) {
        dimensoesInput.value = p.cubagem;
    }
}