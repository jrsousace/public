export const name = 'USUÁRIOS';
export function init() {
    console.log('Módulo USUÁRIOS inicializado');
    window.renderUsersPage = renderUsersPage;
    window.generateAutoPass = generateAutoPass;
    window.createNewUser = createNewUser;
    window.deleteUser = deleteUser;
    window.toggleRoleFields = toggleRoleFields;
    window.iniciarListenerNotificacoes = iniciarListenerNotificacoes;
    window.enviarNotificacao = enviarNotificacao;
    window.marcarNotificacaoLida = marcarNotificacaoLida;
    window.togglePainelNotificacoes = togglePainelNotificacoes;
    window.dispatchSmartNotification = dispatchSmartNotification;
    window.renderProprio = renderProprio;
    window.abrirEditorProprio = abrirEditorProprio;
    window.salvarProprio = salvarProprio;
    window.toggleTree = toggleTree;
    window.atualizarOpcoesGestorProprio = atualizarOpcoesGestorProprio;
    window.excluirProprio = excluirProprio;
}
async function renderUsersPage(container) {
    if (!ROLE_PERMISSIONS[CURRENT_USER.role].canManageUsers) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3><p>Sem permissão.</p></div>`;
        return;
    }
    container.innerHTML = '<div class="card" style="text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> Carregando usuários...</div>';
    const users = await StorageManager.getUsers();
    let rows = "";
    if (users && users.length > 0) {
        rows = users.map(u => {
            if (!u) return ''; 
            const vinculo = u.role === 'TERCEIRO' ? `<br><span style="font-size:0.65rem; color:#aaa;">CNPJ: ${u.cnpjVinculado || 'N/A'}</span>` : '';
            return `
            <tr style="border-bottom:1px solid #333;">
                <td style="padding:10px;">${u.matricula || '-'}</td>
                <td>${u.name || '-'}<br><span style="font-size:0.7rem; color:#888;">${u.email || '-'}</span></td>
                <td>${u.user || '-'}</td>
                <td><span class="badge ${u.role || 'USER'}">${u.role || 'Não definido'}</span>${vinculo}</td>
                <td style="text-align:right;">
                    <button class="mark-btn btn-del-user" data-id="${u.id_doc}" style="border-color:#FF3131; color:#FF3131; padding:2px 8px;"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`;
        }).join('');
    } else {
        rows = `<tr><td colspan="5" style="text-align:center; padding:15px; font-style:italic;">Nenhum usuário encontrado na base.</td></tr>`;
    }

    const template = document.getElementById('tpl-usuarios');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-usuarios não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const tbody = clone.getElementById('tbody-usuarios');
    if (tbody) tbody.innerHTML = rows;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function(e) {
        if (e.target.closest('#btn-create-user')) {
            window.createNewUser();
            return;
        }
        const btnDel = e.target.closest('.btn-del-user');
        if (btnDel) {
            window.deleteUser(btnDel.getAttribute('data-id'));
            return;
        }
    });

    wrapper.addEventListener('input', function(e) {
        if (e.target.id === 'new-mat' || e.target.id === 'new-name') {
            window.generateAutoPass();
        } else if (e.target.id === 'new-cpf' || e.target.id === 'new-cnpj-vinculo') {
            if (typeof window.applyCpfCnpjMask === 'function') window.applyCpfCnpjMask(e.target);
        }
    });

    wrapper.addEventListener('change', function(e) {
        if (e.target.id === 'new-role') {
            window.toggleRoleFields();
        }
    });

    container.appendChild(wrapper);
}
function toggleRoleFields() {
    const role = document.getElementById('new-role').value;
    const divCnpj = document.getElementById('div-vinculo-cnpj');
    if (role === 'TERCEIRO') {
        divCnpj.style.display = 'block';
    } else {
        divCnpj.style.display = 'none';
        document.getElementById('new-cnpj-vinculo').value = '';
    }
}
function generateAutoPass() {
    const mat = document.getElementById('new-mat').value.trim();
    const name = document.getElementById('new-name').value.trim();
    if (mat && name) {
        document.getElementById('new-pass').value = mat + name.split(' ').map(n => n[0]).join('').toUpperCase();
    }
}
async function createNewUser() {
    const matricula = document.getElementById('new-mat').value.trim();
    const name = document.getElementById('new-name').value.trim();
    const cpf = document.getElementById('new-cpf').value.trim();
    const email = document.getElementById('new-email').value.trim();
    const telefone = document.getElementById('new-tel').value.trim();
    const user = document.getElementById('new-user').value.trim();
    const pass = document.getElementById('new-pass').value.trim();
    const role = document.getElementById('new-role').value;
    const cnpjVinculado = document.getElementById('new-cnpj-vinculo').value.replace(/\D/g, '');
    if (!name || !user || !pass || !email) { notify("Nome, Login, E-mail e Senha são obrigatórios.", "error"); return; }
    if (pass.length < 6) { notify("A senha gerada deve ter pelo menos 6 caracteres.", "error"); return; }
    if (role === 'TERCEIRO' && !cnpjVinculado) { notify("Para terceiros, o CNPJ da empresa é obrigatório.", "error"); return; }
    notify("Validando e criando acessos...", "info");
    const checkEmail = await db.collection('usuarios').where('email', '==', email).get();
    if (!checkEmail.empty) { notify("Erro: Este e-mail já possui cadastro na base.", "error"); return; }
    try {
        const secondaryApp = firebase.apps.length > 1 ? firebase.app("Secondary") : firebase.initializeApp(firebase.app().options, "Secondary");
        await secondaryApp.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
        let firebaseUserId = null;
        try {
            const userCredential = await secondaryApp.auth().createUserWithEmailAndPassword(email, pass);
            firebaseUserId = userCredential.user.uid; 
        } finally {
            await secondaryApp.auth().signOut(); 
        }
        if(!firebaseUserId) throw new Error("Falha ao obter ID seguro do Authentication.");
        const newUser = { 
            id: firebaseUserId, matricula: matricula, name: name, cpf: cpf, email: email, 
            telefone: telefone, user: user, pass: pass, role: role, 
            cnpjVinculado: role === 'TERCEIRO' ? cnpjVinculado : null,
            timestamp: new Date().toISOString() 
        };
        await db.collection('usuarios').doc(firebaseUserId).set(newUser);
        notify(`Usuário ${name} criado com sucesso e pronto para login!`, "success"); 
        renderUsersPage(document.getElementById('workspace')); 
    } catch (error) {
        console.error("Erro:", error);
        notify("Erro ao criar usuário.", "error");
    }
}
async function deleteUser(id) {
    if(!confirm("Atenção: Apenas o registro do banco de dados será apagado. Continuar?")) return;
    const res = await StorageManager.deleteUser(id);
    if (res.success) { 
        notify("Usuário excluído do banco."); 
        renderUsersPage(document.getElementById('workspace')); 
    } else { notify(res.msg, "error"); }
}
// MÓDULO DE NOTIFICAÇOES
let notificacoesAtivas = [];

function iniciarListenerNotificacoes() {
    // 1. Garante que a UI do sino e do painel exista no cabeçalho
    let bellContainer = document.getElementById('notif-bell-container');
    if(!bellContainer) {
        const headerRight = document.querySelector('header > div:last-child');
        if(headerRight) {
            const notifHTML = `
                <div id="notif-bell-container" style="position:relative; display:inline-block; margin-right:20px; cursor:pointer;">
                    <i class="fa-solid fa-bell" style="font-size:1.2rem; color:var(--eletra-aqua);"></i>
                    <span id="notif-badge" style="display:none; position:absolute; top:-5px; right:-8px; background:#FF3131; color:white; border-radius:50%; font-size:0.6rem; padding:2px 5px; font-weight:bold;">0</span>
                    
                    <div id="notif-panel" style="display:none; position:absolute; top:30px; right:0; width:320px; background:var(--bg-asfalto); border:1px solid var(--eletra-orange); border-radius:8px; box-shadow:0 10px 30px rgba(0,0,0,0.8); z-index:10000; text-align:left;">
                        <div style="padding:15px; border-bottom:1px solid #333; font-weight:bold; color:var(--eletra-orange);">Centro de Alertas</div>
                        <div id="notif-list" style="max-height:300px; overflow-y:auto; padding:10px;"></div>
                    </div>
                </div>
            `;
            headerRight.insertAdjacentHTML('afterbegin', notifHTML);

            // 2. Adiciona os listeners de clique após a criação dos elementos
            bellContainer = document.getElementById('notif-bell-container');
            const panel = document.getElementById('notif-panel');

            bellContainer.addEventListener('click', (e) => {
                e.stopPropagation(); // Impede que o clique no sino feche o painel imediatamente
                togglePainelNotificacoes();
            });

            // Listener para fechar o painel ao clicar fora
            document.addEventListener('click', (e) => {
                // Se o painel estiver aberto e o clique for fora do container do sino, fecha o painel.
                if (panel && panel.style.display === 'block' && !bellContainer.contains(e.target)) {
                    panel.style.display = 'none';
                }
            });
        }
    }

    // 3. Inicia o listener do Firebase
    if (!CURRENT_USER) return;
    let query = db.collection('notificacoes').where('read', '==', false);
    // Trava de Contexto: Terceiro ouve por CNPJ, Eletra ouve por UserID
    if (CURRENT_USER.role === 'TERCEIRO' && CURRENT_USER.cnpjVinculado) {
        query = query.where('cnpjVinculado', '==', CURRENT_USER.cnpjVinculado);
    } else {
        query = query.where('userId', '==', CURRENT_USER.id);
    }

    query.onSnapshot(snapshot => {
        notificacoesAtivas = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const badge = document.getElementById('notif-badge');
        if (badge) {
            badge.innerText = notificacoesAtivas.length;
            badge.style.display = notificacoesAtivas.length > 0 ? 'flex' : 'none';
        }
        snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
                const data = change.doc.data();
                const ageMs = new Date() - new Date(data.timestamp);
                if (ageMs < 120000) { 
                    notify(`🔔 ${data.message || data.titulo}`, 'info'); 
                }
            }
        });
        renderPainelNotificacoes();
    });
}

async function enviarNotificacao(alvoId, tipoAlvo, titulo, mensagem, linkRef = null) {
    const payload = {
        titulo: titulo,
        message: mensagem,
        read: false,
        linkRef: linkRef,
        remetente: CURRENT_USER.name,
        timestamp: new Date().toISOString()
    };
    if (tipoAlvo === 'CNPJ') {
        payload.cnpjVinculado = alvoId.replace(/\D/g, '');
    } else {
        payload.userId = alvoId;
    }
    try { await db.collection('notificacoes').add(payload); } 
    catch(e) { console.error("Falha ao enviar notificação: ", e); }
}

async function marcarNotificacaoLida(id) {
    try { await db.collection('notificacoes').doc(id).update({ read: true }); } 
    catch(e) { console.error("Erro ao marcar como lida:", e); }
}

function togglePainelNotificacoes() {
    const painel = document.getElementById('notif-panel');
    if (!painel) return;

    const isVisible = painel.style.display === 'block';
    painel.style.display = isVisible ? 'none' : 'block';

    // Apenas renderiza o conteúdo ao abrir o painel para otimizar
    if (!isVisible) {
        renderPainelNotificacoes();
    }
}
async function dispatchSmartNotification(message, type, subCategory, creatorId = null) {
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
function renderPainelNotificacoes() {
    const container = document.getElementById('notif-list');
    if (!container) return;
    if (notificacoesAtivas.length === 0) {
        container.innerHTML = `<div style="padding:20px; text-align:center; color:#888;">Nenhuma notificação nova.</div>`;
        return;
    }
    notificacoesAtivas.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    container.innerHTML = notificacoesAtivas.map(notif => {
        const timeStr = new Date(notif.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
        return `
            <div class="notif-item" data-doc-id="${notif.id}" style="padding: 12px; border-bottom: 1px solid #333; cursor:pointer; display:flex; justify-content:space-between; align-items:flex-start;" 
                 onmouseover="this.style.background='#222'" onmouseout="this.style.background='transparent'">
                <div style="flex: 1;">
                    <strong style="color:var(--eletra-aqua); font-size:0.85rem;">${notif.titulo || 'Aviso do Sistema'}</strong><br>
                    <span style="font-size:0.75rem; color:#ccc;">${notif.message}</span><br>
                    <span style="font-size:0.65rem; color:#888;"><i class="fa-regular fa-clock"></i> ${timeStr} | Por: ${notif.remetente || 'Robô EletraLog'}</span>
                </div>
                <button class="mark-btn" style="background:transparent; border:none; color:#FF3131; cursor:pointer;" title="Marcar como lida">
                    <i class="fa-solid fa-circle-check"></i>
                </button>
            </div>
        `;
    }).join('');

    // Adiciona o listener de clique para marcar como lida
    container.querySelectorAll('.notif-item').forEach(item => {
        item.addEventListener('click', () => marcarNotificacaoLida(item.dataset.docId));
    });
}

/* =========================================
   MÓDULO: USUÁRIOS PRÓPRIOS (ÁRVORE HIERÁRQUICA E MATRIZ)
   ========================================= */
async function renderProprio(container) {
    if (ROLE_PERMISSIONS[CURRENT_USER.role].level < 3) {
        container.innerHTML = `<div class="card"><h3 style="color:#FF3131">Acesso Restrito</h3></div>`; return;
    }
    container.innerHTML = '<div style="color:white; padding:20px; text-align:center;"><i class="fa-solid fa-spinner fa-spin"></i> A carregar organograma interno...</div>';

    let usuarios = [];
    let propriosDB = {};
    try {
        const snapU = await db.collection('usuarios').get();
        snapU.forEach(d => {
            const role = String(d.data().role || d.data().perfil).toUpperCase();
            if(role !== 'TERCEIRO') usuarios.push({ id: d.id, ...d.data() });
        });
        
        const snapP = await db.collection('proprios').get();
        snapP.forEach(d => { propriosDB[d.id] = d.data(); });
    } catch(e) { console.error(e); }

    window.usuariosPropriosCache = usuarios;
    window.propriosDBCache = propriosDB;

    const isMaster = ROLE_PERMISSIONS[CURRENT_USER.role].level === 4;
    const isGestor = ROLE_PERMISSIONS[CURRENT_USER.role].level >= 3;

    const masters = usuarios.filter(u => String(u.role).toUpperCase() === 'MASTER');
    const gestores = usuarios.filter(u => String(u.role).toUpperCase() === 'GESTOR');
    const users = usuarios.filter(u => String(u.role).toUpperCase() === 'USER' || String(u.role).toUpperCase() === 'ANALISTA');

    function buildNode(u, level) {
        const p = window.propriosDBCache[u.id] || {};
        const areasHtml = p.areas && p.areas.length > 0 ? p.areas.map(a => `<span class="badge" style="background:#333; color:var(--eletra-aqua); margin-right:4px;">${a}</span>`).join('') : '<span style="color:#FF3131;">Matriz Pendente</span>';
        const unidade = p.unidade || 'Não definida';
        const roleStr = String(u.role).toUpperCase();
        
        // Trava: Gestor não edita Master
        let canEdit = isMaster || (roleStr !== 'MASTER');
        let btnEdit = canEdit ? `<button class="mark-btn action btn-edit-proprio" data-id="${u.id}" style="border-color:var(--eletra-orange); color:var(--eletra-orange); padding:4px 8px; font-size:0.65rem;"><i class="fa-solid fa-pencil"></i> EDITAR</button>` : `<span style="font-size:0.65rem; color:#888; margin-right:5px;"><i class="fa-solid fa-lock"></i> Sem permissão</span>`;

        let canDelete = isGestor && canEdit && (u.id !== CURRENT_USER.id);
        let btnDelete = canDelete ? `<button class="mark-btn action btn-del-proprio" data-id="${u.id}" data-nome="${(u.name || u.nome || '')}" style="border-color:#FF3131; color:#FF3131; padding:4px 8px; font-size:0.65rem; margin-left:5px;" title="Excluir Usuário"><i class="fa-solid fa-trash"></i></button>` : '';

        let hasChildren = false;
        let childrenHtml = '';
        
        // Monta a Cascata Recursiva Dinâmica (Filhos do Nó independente do Perfil)
        const myChildren = usuarios.filter(child => window.propriosDBCache[child.id]?.gestorResponsavelId === u.id);
        if(myChildren.length > 0) {
            hasChildren = true;
            childrenHtml = `<div id="tree-${u.id}" class="tree-children" style="display:none; margin-left:15px; border-left:2px solid #444; padding-left:15px; margin-top:10px;">
                ${myChildren.map(child => buildNode(child, level + 1)).join('')}
            </div>`;
        }

                let toggleBtn = hasChildren ? `<button class="btn-toggle-tree" data-target="tree-${u.id}" style="background:none; border:none; color:white; cursor:pointer; width:30px; font-size:1rem;"><i class="fa-solid fa-chevron-right"></i></button>` : `<span style="width:30px; display:inline-block;"></span>`;

        let colorRole = roleStr === 'MASTER' ? '#FF3131' : (roleStr === 'GESTOR' ? 'var(--eletra-orange)' : 'var(--eletra-aqua)');
        let iconRole = roleStr === 'MASTER' ? 'fa-user-tie' : (roleStr === 'GESTOR' ? 'fa-user-gear' : 'fa-user');

        return `
        <div style="background:rgba(255,255,255,0.02); border:1px solid #333; border-radius:6px; margin-bottom:8px; padding:10px;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; align-items:center; gap:10px;">
                    ${toggleBtn}
                    <div style="display:flex; flex-direction:column;">
                        <span style="color:white; font-weight:bold; font-size:0.95rem;">
                            <i class="fa-solid ${iconRole}" style="color:${colorRole}; margin-right:5px;"></i> ${u.name || u.nome || '-'}
                        </span>
                        <span style="font-size:0.7rem; color:#888;">${u.email}</span>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:20px; text-align:right; flex-wrap:wrap;">
                    <span style="font-size:0.65rem; font-weight:bold; border:1px solid ${colorRole}; color:${colorRole}; padding:2px 6px; border-radius:3px;">${roleStr}</span>
                    <span style="font-size:0.75rem; color:#ccc; width:120px; text-align:center;">${unidade}</span>
                    <div style="width:250px; text-align:left; line-height:1.4;">${areasHtml}</div>
                    <div style="min-width:120px; text-align:right; white-space:nowrap;">${btnEdit}${btnDelete}</div>
                </div>
            </div>
            ${childrenHtml}
        </div>
        `;
    }

    // O que ficou orfão de Gestor/Master, listamos fora da hierarquia
    const gestoresSemVinculo = gestores.filter(g => {
        const mId = propriosDBCache[g.id]?.gestorResponsavelId;
        if (!mId) return true;
        return !usuarios.some(u => u.id === mId);
    });
    const usersSemVinculo = users.filter(u => {
        const gId = propriosDBCache[u.id]?.gestorResponsavelId;
        if (!gId) return true;
        return !usuarios.some(usr => usr.id === gId);
    });

    let htmlTree = `<h4 style="color:var(--eletra-orange); margin-bottom:15px;"><i class="fa-solid fa-sitemap"></i> Organograma Logístico</h4>`;
    
    masters.forEach(m => { htmlTree += buildNode(m, 1); });

    if (gestoresSemVinculo.length > 0 || usersSemVinculo.length > 0) {
        htmlTree += `<h5 style="color:#FF3131; margin-top:20px; margin-bottom:10px;"><i class="fa-solid fa-triangle-exclamation"></i> Colaboradores Sem Vínculo (Requer Atribuição)</h5>`;
        gestoresSemVinculo.forEach(g => { htmlTree += buildNode(g, 1); });
        usersSemVinculo.forEach(u => { htmlTree += buildNode(u, 1); });
    }

    const template = document.getElementById('tpl-usuarios-proprios');
    if (!template) {
        container.innerHTML = '<div style="color:#FF3131; padding:20px;">Erro: Template tpl-usuarios-proprios não encontrado.</div>';
        return;
    }

    container.innerHTML = '';
    const clone = template.content.cloneNode(true);
    
    const treeContainer = clone.getElementById('tree-container');
    if (treeContainer) treeContainer.innerHTML = htmlTree;

    const wrapper = document.createElement('div');
    wrapper.appendChild(clone);

    wrapper.addEventListener('click', function(e) {
        const btnToggleTree = e.target.closest('.btn-toggle-tree');
        if (btnToggleTree) {
            window.toggleTree(btnToggleTree.getAttribute('data-target'), btnToggleTree);
            return;
        }
        const btnEdit = e.target.closest('.btn-edit-proprio');
        if (btnEdit) {
            window.abrirEditorProprio(btnEdit.getAttribute('data-id'));
            return;
        }
        const btnDel = e.target.closest('.btn-del-proprio');
        if (btnDel) {
            window.excluirProprio(btnDel.getAttribute('data-id'), btnDel.getAttribute('data-nome'));
            return;
        }
        if (e.target.closest('#btn-cancel-proprio')) {
            document.getElementById('editor-proprio').style.display='none';
            return;
        }
        if (e.target.closest('#btn-save-proprio')) {
            window.salvarProprio();
            return;
        }
    });

    wrapper.addEventListener('change', function(e) {
        if (e.target.id === 'ep-role') {
            window.atualizarOpcoesGestorProprio();
        }
    });

    container.appendChild(wrapper);
}

function toggleTree(id, btn) {
    const el = document.getElementById(id);
    if (el.style.display === 'none') {
        el.style.display = 'block';
        btn.innerHTML = '<i class="fa-solid fa-chevron-down"></i>';
    } else {
        el.style.display = 'none';
        btn.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
    }
}

async function abrirEditorProprio(id) {
    const u = window.usuariosPropriosCache.find(x => x.id === id);
    if(!u) return;

    const roleStr = String(u.role).toUpperCase();
    const p = window.propriosDBCache[id] || {};

    document.getElementById('ep-id').value = id;
    document.getElementById('ep-nome').innerText = `Configurar: ${u.name || u.nome} (${roleStr})`;
    document.getElementById('ep-unidade').value = p.unidade || 'Matriz (Eusébio)';
    document.querySelectorAll('.ep-area').forEach(chk => { chk.checked = p.areas && p.areas.includes(chk.value); });
    
    // Popula o Dropdown de Perfil com base no nível do usuário logado
    const selectRole = document.getElementById('ep-role');
    const myLevel = ROLE_PERMISSIONS[CURRENT_USER.role].level;
    let rolesOptions = '';
    if (myLevel >= 4) rolesOptions += `<option value="MASTER" ${roleStr === 'MASTER' ? 'selected' : ''}>MASTER</option>`;
    if (myLevel >= 3) rolesOptions += `<option value="GESTOR" ${roleStr === 'GESTOR' ? 'selected' : ''}>GESTOR</option>`;
    if (myLevel >= 2) rolesOptions += `<option value="USER" ${roleStr === 'USER' || roleStr === 'ANALISTA' ? 'selected' : ''}>USER</option>`;
    selectRole.innerHTML = rolesOptions;
    
    window.atualizarOpcoesGestorProprio(p.gestorResponsavelId);

    document.getElementById('editor-proprio').style.display = 'block';
    document.getElementById('editor-proprio').scrollIntoView({behavior: "smooth"});
}

function atualizarOpcoesGestorProprio(preSelectedGestorId = null) {
    const currentSelectedRole = document.getElementById('ep-role').value;
    const selectGestor = document.getElementById('ep-gestor-id');
    let optionsHtml = '<option value="">Nenhum / Sem Vínculo</option>';
    
    if (currentSelectedRole === 'USER' || currentSelectedRole === 'ANALISTA') {
        const gestores = window.usuariosPropriosCache.filter(x => String(x.role).toUpperCase() === 'GESTOR');
        gestores.forEach(g => {
            const selected = preSelectedGestorId === g.id ? 'selected' : '';
            optionsHtml += `<option value="${g.id}" ${selected}>${g.name || g.nome} (Gestor)</option>`;
        });
        selectGestor.disabled = false;
    } else if (currentSelectedRole === 'GESTOR') {
        const editingUserId = document.getElementById('ep-id').value;
        const mastersEGestores = window.usuariosPropriosCache.filter(x => {
            const r = String(x.role).toUpperCase();
            return (r === 'MASTER' || r === 'GESTOR') && x.id !== editingUserId;
        });
        mastersEGestores.forEach(m => {
            const selected = preSelectedGestorId === m.id ? 'selected' : '';
            optionsHtml += `<option value="${m.id}" ${selected}>${m.name || m.nome} (${m.role})</option>`;
        });
        selectGestor.disabled = false;
    } else {
        selectGestor.disabled = true;
    }
    
    selectGestor.innerHTML = optionsHtml;
}

async function salvarProprio() {
    const id = document.getElementById('ep-id').value;
    const unidade = document.getElementById('ep-unidade').value;
    const gestorId = document.getElementById('ep-gestor-id').value;
    const newRole = document.getElementById('ep-role').value;
    const areasMarcadas = Array.from(document.querySelectorAll('.ep-area:checked')).map(cb => cb.value);
    
    notify("Salvando matriz no banco de dados...", "info");
    try {
        const payload = { 
            unidade: unidade, 
            areas: areasMarcadas, 
            gestorResponsavelId: gestorId,
            atualizadoEm: new Date().toISOString() 
        };
        await db.collection('proprios').doc(id).set(payload, {merge: true});
        await db.collection('usuarios').doc(id).update({ 
            unidade: unidade, 
            areas: areasMarcadas,
            gestorResponsavelId: gestorId,
            role: newRole
        });
        
        notify("Matriz e Vínculo atualizados com sucesso!", "success");
        renderProprio(document.getElementById('workspace'));
    } catch(e) { notify("Erro ao salvar.", "error"); }
}

async function excluirProprio(id, nome) {
    if(!confirm(`ATENÇÃO: Deseja realmente excluir permanentemente o usuário ${nome}?`)) return;
    try {
        await db.collection('usuarios').doc(id).delete();
        await db.collection('proprios').doc(id).delete();
        notify(`Usuário ${nome} excluído com sucesso.`, "success");
        renderProprio(document.getElementById('workspace'));
    } catch(e) {
        console.error(e);
        notify("Erro ao excluir usuário.", "error");
    }
}