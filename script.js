document.addEventListener('DOMContentLoaded', () => {
    const mainApp = document.getElementById('main-app');
    const authScreen = document.getElementById('auth-screen');
    const loginForm = document.getElementById('login-form');
    const loginSubmit = document.getElementById('login-submit');
    const loginError = document.getElementById('login-error');
    const form = document.getElementById('ticket-form');
    const submitBtn = document.getElementById('submit-btn');
    const tableBody = document.getElementById('tickets-table-body');
    const recentTableBody = document.getElementById('recent-table-body');
    const tableState = document.getElementById('table-state');
    const recentEmpty = document.getElementById('recent-empty');
    const recordCount = document.getElementById('record-count');
    const searchInput = document.getElementById('ticket-search');
    const statusFilter = document.getElementById('status-filter');
    const departmentFilter = document.getElementById('department-filter');
    const deletedSearchInput = document.getElementById('deleted-search');
    const deletedTableBody = document.getElementById('deleted-table-body');
    const deletedTableState = document.getElementById('deleted-table-state');
    const clearDeletedBtn = document.getElementById('clear-deleted-btn');
    const storageStatus = document.getElementById('storage-status');
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');
    const drawer = document.getElementById('ticket-drawer');
    const drawerOverlay = document.getElementById('drawer-overlay');
    let tickets = [];
    let deletedTickets = [];
    let selectedTicket = null;
    let archiveReady = true;
    let activityChart = null;
    let statusChart = null;
    let dashboardStarted = false;

    const configReady = Boolean(
        window.APP_CONFIG?.SUPABASE_URL &&
        window.APP_CONFIG?.SUPABASE_ANON_KEY &&
        !window.APP_CONFIG.SUPABASE_URL.includes('YOUR_PROJECT')
    );
    const tableName = window.APP_CONFIG?.SUPABASE_TABLE || 'tickets';
    const db = configReady
        ? window.supabase.createClient(window.APP_CONFIG.SUPABASE_URL, window.APP_CONFIG.SUPABASE_ANON_KEY)
        : null;

    if (window.lucide) window.lucide.createIcons();

    $('.branch-select').select2({
        placeholder: 'Search or select a branch',
        allowClear: true,
        width: '100%'
    });

    const viewMeta = {
        overview: ['SUPPORT OPERATIONS', 'Dashboard overview'],
        'new-ticket': ['TICKET CREATION', 'Create a support ticket'],
        tickets: ['DATABASE MANAGEMENT', 'All support tickets'],
        deleted: ['AUDIT ARCHIVE', 'Deleted tickets']
    };

    function switchView(viewName) {
        document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.dataset.viewPanel === viewName));
        document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === viewName));
        document.getElementById('page-eyebrow').textContent = viewMeta[viewName][0];
        document.getElementById('page-title').textContent = viewMeta[viewName][1];
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('mobile-overlay').classList.remove('show');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (viewName === 'overview') requestAnimationFrame(renderCharts);
    }

    document.querySelectorAll('[data-view], [data-go-to]').forEach(button => {
        button.addEventListener('click', () => switchView(button.dataset.view || button.dataset.goTo));
    });

    const breakdownModal = document.getElementById('department-breakdown-modal');
    const breakdownList = document.getElementById('breakdown-list');
    const departments = [
        { code: 'OP', name: 'Operations' },
        { code: 'IT', name: 'Information Technology' },
        { code: 'HR', name: 'Human Resources' },
        { code: 'EXP', name: 'Expense' },
        { code: 'MRKT', name: 'Marketing' },
        { code: 'FINANCE', name: 'Finance' }
    ];
    let breakdownStatus = 'Pending';

    function openDepartmentBreakdown(status) {
        breakdownStatus = status;
        const statusTickets = tickets.filter(ticket => ticket.ticket_status === status);
        const total = statusTickets.length;
        document.getElementById('breakdown-kicker').textContent = `${status.toUpperCase()} REQUESTS`;
        document.getElementById('breakdown-title').textContent = `${status} tickets by department`;
        document.getElementById('breakdown-summary').textContent = `${total} ${status.toLowerCase()} ticket${total === 1 ? '' : 's'} across ${departments.length} departments.`;
        breakdownList.innerHTML = '';

        departments.forEach(department => {
            const count = statusTickets.filter(ticket => ticket.department === department.code).length;
            const share = total ? Math.round((count / total) * 100) : 0;
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'breakdown-row';
            row.innerHTML = `
                <span class="department-identity"><span class="department-code">${department.code}</span><span><strong>${department.name}</strong><small>${department.code}-${status}</small></span></span>
                <span class="mini-progress"><span style="width:${share}%"></span></span>
                <span class="breakdown-count"><strong>${count}</strong><small>${share}%</small></span>
                <i data-lucide="chevron-right"></i>`;
            row.addEventListener('click', () => openFilteredTicketList(status, department.code));
            breakdownList.appendChild(row);
        });
        if (window.lucide) window.lucide.createIcons();
        breakdownModal.classList.add('show');
        breakdownModal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('no-scroll');
    }

    function closeDepartmentBreakdown() {
        breakdownModal.classList.remove('show');
        breakdownModal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('no-scroll');
    }

    function openFilteredTicketList(status, department = 'All') {
        statusFilter.value = status;
        departmentFilter.value = department;
        searchInput.value = '';
        closeDepartmentBreakdown();
        renderTickets();
        switchView('tickets');
    }

    function addBreakdownTrigger(elementId, status) {
        const element = document.getElementById(elementId);
        element.addEventListener('click', () => openDepartmentBreakdown(status));
        element.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openDepartmentBreakdown(status);
            }
        });
    }
    addBreakdownTrigger('pending-stat-card', 'Pending');
    addBreakdownTrigger('closed-stat-card', 'Closed');
    document.getElementById('close-breakdown').addEventListener('click', closeDepartmentBreakdown);
    document.getElementById('view-all-breakdown').addEventListener('click', () => openFilteredTicketList(breakdownStatus));
    breakdownModal.addEventListener('click', event => {
        if (event.target === breakdownModal) closeDepartmentBreakdown();
    });

    document.getElementById('menu-btn').addEventListener('click', () => {
        document.getElementById('sidebar').classList.add('open');
        document.getElementById('mobile-overlay').classList.add('show');
    });
    [document.getElementById('sidebar-close'), document.getElementById('mobile-overlay')].forEach(element => {
        element.addEventListener('click', () => {
            document.getElementById('sidebar').classList.remove('open');
            document.getElementById('mobile-overlay').classList.remove('show');
        });
    });

    const now = new Date();
    document.getElementById('today-date').textContent = new Intl.DateTimeFormat('en-UG', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
    const hour = now.getHours();
    document.getElementById('time-greeting').textContent = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';

    function setConnectionStatus(connected, message) {
        storageStatus.classList.toggle('connected', connected);
        storageStatus.classList.toggle('error', !connected);
        storageStatus.querySelector('span:last-child').textContent = message;
    }

    function showToast(message, type = 'success') {
        toastMessage.textContent = message;
        toast.className = `toast show ${type}`;
        toast.querySelector('.toast-icon').innerHTML = type === 'error'
            ? '<i data-lucide="circle-alert"></i>'
            : '<i data-lucide="circle-check"></i>';
        if (window.lucide) window.lucide.createIcons();
        window.clearTimeout(showToast.timer);
        showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 4500);
    }
    document.getElementById('close-toast').addEventListener('click', () => toast.classList.remove('show'));

    function requireConfiguration() {
        if (db) return true;
        setConnectionStatus(false, 'Setup required');
        showToast('Supabase is not configured. Add the project URL and publishable key in config.js.', 'error');
        return false;
    }

    async function checkConnection() {
        if (!configReady) {
            setConnectionStatus(false, 'Setup required');
            return false;
        }
        const { error } = await db.from(tableName).select('id').limit(1);
        setConnectionStatus(!error, error ? 'Connection failed' : 'Connected and live');
        if (error) console.error('Supabase connection error:', error);
        return !error;
    }

    $('#add-branch').on('click', () => {
        const input = window.prompt('Enter the new branch name:');
        const newBranch = input?.trim().toUpperCase();
        if (!newBranch) return;
        const exists = Array.from(document.querySelectorAll('#branch-select option'))
            .some(option => option.value.toUpperCase() === newBranch);
        if (exists) return showToast('That branch is already available.', 'error');
        $('.branch-select').append(new Option(newBranch, newBranch, true, true)).trigger('change');
        showToast(`${newBranch} was added to the branch list.`);
    });

    $('#delete-branch').on('click', () => {
        const branch = $('.branch-select').val();
        if (!branch) return showToast('Select a branch before removing it.', 'error');
        if (window.confirm(`Remove ${branch} from this browser's branch list?`)) {
            document.querySelectorAll('#branch-select option').forEach(option => {
                if (option.value === branch) option.remove();
            });
            $('.branch-select').val(null).trigger('change');
            showToast(`${branch} was removed.`);
        }
    });

    document.getElementById('explanation').addEventListener('input', event => {
        document.getElementById('explanation-count').textContent = event.target.value.length;
    });
    form.addEventListener('reset', () => {
        window.setTimeout(() => {
            $('.branch-select').val(null).trigger('change');
            document.getElementById('quantity').value = 1;
            document.getElementById('ticket-status').value = 'Pending';
            document.getElementById('explanation-count').textContent = '0';
        });
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!form.reportValidity() || !requireConfiguration()) return;
        const values = Object.fromEntries(new FormData(form).entries());
        const ticket = {
            department: values.department,
            branch: values.branch,
            branch_employee_name: values.branch_employee_name.trim(),
            position: values.position,
            reason_for_ticket: values.reason_for_ticket.trim(),
            qty: Number(values.qty),
            problem_explanation: values.problem_explanation.trim(),
            responsible_person: values.responsible_person.trim(),
            ticket_status: values.ticket_status,
            created_by_who: values.created_by_who.trim(),
            closing_date: values.closing_date || null,
            details: values.details.trim() || null
        };

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="button-spinner"></span>Saving ticket...';
        const { data, error } = await db.from(tableName).insert(ticket).select('*').single();

        if (error) {
            console.error('Ticket submission error:', error);
            showToast(`Ticket was not saved: ${error.message}`, 'error');
        } else {
            tickets.unshift(data);
            renderAll();
            showToast(`Ticket ${data.ticket_number} was saved successfully.`);
            form.reset();
            window.setTimeout(() => switchView('overview'), 500);
        }
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="send"></i>Submit ticket';
        if (window.lucide) window.lucide.createIcons();
    });

    async function loadTickets(showFeedback = false) {
        if (!requireConfiguration()) return;
        setTableLoading();
        const refreshIcons = document.querySelectorAll('#global-refresh svg, #refresh-tickets-btn svg, #refresh-deleted-btn svg');
        refreshIcons.forEach(icon => icon.classList.add('spinning'));
        const [activeResult, deletedResult] = await Promise.all([
            db.from(tableName).select('*').order('created_at', { ascending: false }).limit(1000),
            db.from('deleted_tickets').select('*').order('deleted_at', { ascending: false }).limit(1000)
        ]);
        refreshIcons.forEach(icon => icon.classList.remove('spinning'));

        if (activeResult.error) {
            console.error('Ticket loading error:', activeResult.error);
            tableState.innerHTML = '<strong>Unable to load tickets</strong><span>Check the database connection and try again.</span>';
            if (showFeedback) showToast(`Could not refresh tickets: ${activeResult.error.message}`, 'error');
            return;
        }
        tickets = activeResult.data || [];
        if (deletedResult.error) {
            console.warn('Deletion archive is not ready:', deletedResult.error);
            deletedTickets = [];
            archiveReady = false;
            deletedTableState.innerHTML = '<strong>Archive setup required</strong><span>Run the updated supabase-setup.sql file in Supabase.</span>';
        } else {
            deletedTickets = (deletedResult.data || []).filter(ticket => !isDeletedTicketExpired(ticket));
            archiveReady = true;
        }
        renderAll();
        if (showFeedback) showToast('Dashboard data is up to date.');
    }

    function setTableLoading() {
        clearDeletedBtn.disabled = true;
        tableState.hidden = false;
        deletedTableState.hidden = false;
        recentEmpty.hidden = false;
        tableBody.innerHTML = '';
        deletedTableBody.innerHTML = '';
        recentTableBody.innerHTML = '';
    }

    function renderAll() {
        renderStats();
        renderRecentTickets();
        renderTickets();
        renderDeletedTickets();
        renderCharts();
        document.getElementById('nav-ticket-count').textContent = tickets.length > 999 ? '999+' : tickets.length;
        document.getElementById('nav-deleted-count').textContent = deletedTickets.length > 999 ? '999+' : deletedTickets.length;
    }

    function renderStats() {
        const pending = tickets.filter(ticket => ticket.ticket_status !== 'Closed').length;
        const closed = tickets.filter(ticket => ticket.ticket_status === 'Closed').length;
        const branches = new Set(tickets.map(ticket => ticket.branch).filter(Boolean)).size;
        const pendingPercent = tickets.length ? Math.round((pending / tickets.length) * 100) : 0;
        const closedPercent = tickets.length ? Math.round((closed / tickets.length) * 100) : 0;
        setText('stat-total', tickets.length);
        setText('stat-pending', pending);
        setText('stat-closed', closed);
        setText('stat-branches', branches);
        setText('pending-share', `${pendingPercent}%`);
        setText('closed-share', `${closedPercent}%`);
        setText('donut-total', tickets.length);
        setText('legend-pending', pending);
        setText('legend-closed', closed);
        document.getElementById('pending-progress').style.width = `${pendingPercent}%`;
        document.getElementById('closed-progress').style.width = `${closedPercent}%`;
    }

    function renderRecentTickets() {
        recentTableBody.innerHTML = '';
        const recent = tickets.slice(0, 6);
        recentEmpty.hidden = recent.length > 0;
        recent.forEach(ticket => {
            const row = document.createElement('tr');
            row.tabIndex = 0;
            row.innerHTML = `
                <td><span class="ticket-code">${escapeHtml(ticket.ticket_number)}</span></td>
                <td><div class="request-cell"><strong>${escapeHtml(ticket.reason_for_ticket)}</strong><span>${escapeHtml(ticket.department)}</span></div></td>
                <td>${escapeHtml(ticket.branch)}</td>
                <td>${escapeHtml(ticket.responsible_person)}</td>
                <td><span class="date-cell">${formatRelativeDate(ticket.created_at)}</span></td>
                <td>${statusBadge(ticket.ticket_status)}</td>`;
            row.addEventListener('click', () => openTicketDrawer(ticket));
            row.addEventListener('keydown', event => { if (event.key === 'Enter') openTicketDrawer(ticket); });
            recentTableBody.appendChild(row);
        });
    }

    function getFilteredTickets() {
        const query = searchInput.value.trim().toLowerCase();
        return tickets.filter(ticket => {
            const matchesStatus = statusFilter.value === 'All' || ticket.ticket_status === statusFilter.value;
            const matchesDepartment = departmentFilter.value === 'All' || ticket.department === departmentFilter.value;
            const searchable = [ticket.ticket_number, ticket.department, ticket.branch, ticket.branch_employee_name,
                ticket.reason_for_ticket, ticket.responsible_person, ticket.created_by_who]
                .filter(Boolean).join(' ').toLowerCase();
            return matchesStatus && matchesDepartment && searchable.includes(query);
        });
    }

    function renderTickets() {
        const filtered = getFilteredTickets();
        tableBody.innerHTML = '';
        tableState.hidden = filtered.length > 0;
        if (!filtered.length) {
            tableState.innerHTML = tickets.length
                ? '<strong>No matching tickets</strong><span>Try changing your search or filters.</span>'
                : '<strong>No tickets yet</strong><span>Submitted support tickets will appear here.</span>';
        }
        recordCount.textContent = `${filtered.length} of ${tickets.length} ticket${tickets.length === 1 ? '' : 's'}`;

        filtered.forEach(ticket => {
            const row = document.createElement('tr');
            row.tabIndex = 0;
            row.innerHTML = `
                <td><span class="ticket-code">${escapeHtml(ticket.ticket_number)}</span></td>
                <td><span class="date-cell">${formatDate(ticket.created_at)}</span></td>
                <td><span class="department-chip">${escapeHtml(ticket.department)}</span></td>
                <td>${escapeHtml(ticket.branch)}</td>
                <td>${escapeHtml(ticket.branch_employee_name)}</td>
                <td><div class="request-cell"><strong>${escapeHtml(ticket.reason_for_ticket)}</strong><span>${escapeHtml(truncate(ticket.problem_explanation, 54))}</span></div></td>
                <td>${escapeHtml(ticket.responsible_person)}</td>
                <td>${statusBadge(ticket.ticket_status)}</td>
                <td><span class="date-cell">${ticket.closed_at ? formatDate(ticket.closed_at) : '-'}</span></td>
                <td><button class="row-action" type="button" aria-label="View ticket"><i data-lucide="chevron-right"></i></button></td>`;
            row.addEventListener('click', () => openTicketDrawer(ticket));
            row.addEventListener('keydown', event => { if (event.key === 'Enter') openTicketDrawer(ticket); });
            tableBody.appendChild(row);
        });
        if (window.lucide) window.lucide.createIcons();
    }

    function renderDeletedTickets() {
        const query = deletedSearchInput.value.trim().toLowerCase();
        const filtered = deletedTickets.filter(ticket => [ticket.ticket_number, ticket.department, ticket.branch,
            ticket.branch_employee_name, ticket.reason_for_ticket, ticket.deleted_by]
            .filter(Boolean).join(' ').toLowerCase().includes(query));

        deletedTableBody.innerHTML = '';
        deletedTableState.hidden = filtered.length > 0;
        if (!archiveReady) {
            deletedTableState.innerHTML = '<strong>Archive setup required</strong><span>Run the updated supabase-setup.sql file in Supabase.</span>';
        } else if (!filtered.length) {
            deletedTableState.innerHTML = deletedTickets.length
                ? '<strong>No matching deleted tickets</strong><span>Try a different search phrase.</span>'
                : '<strong>No deleted tickets</strong><span>Tickets removed from the active database will be stored here.</span>';
        }
        document.getElementById('deleted-record-count').textContent = `${filtered.length} archived ticket${filtered.length === 1 ? '' : 's'}`;
        clearDeletedBtn.disabled = !archiveReady || deletedTickets.length === 0;

        filtered.forEach(ticket => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td><span class="ticket-code">${escapeHtml(ticket.ticket_number)}</span></td>
                <td><span class="date-cell">${formatDate(ticket.deleted_at)}</span></td>
                <td><span class="expiry-badge">${formatDeletionExpiry(ticket.deleted_at)}</span></td>
                <td><span class="department-chip">${escapeHtml(ticket.department)}</span></td>
                <td>${escapeHtml(ticket.branch)}</td>
                <td>${escapeHtml(ticket.branch_employee_name)}</td>
                <td><div class="request-cell"><strong>${escapeHtml(ticket.reason_for_ticket)}</strong><span>${escapeHtml(truncate(ticket.problem_explanation, 54))}</span></div></td>
                <td>${escapeHtml(ticket.deleted_by || 'Dashboard user')}</td>
                <td>${statusBadge(ticket.ticket_status)}</td>`;
            deletedTableBody.appendChild(row);
        });
    }

    function renderCharts() {
        if (!window.Chart || !document.getElementById('overview-view').classList.contains('active')) return;
        const labels = [];
        const values = [];
        for (let offset = 6; offset >= 0; offset -= 1) {
            const day = new Date();
            day.setHours(0, 0, 0, 0);
            day.setDate(day.getDate() - offset);
            labels.push(new Intl.DateTimeFormat('en-UG', { weekday: 'short' }).format(day));
            values.push(tickets.filter(ticket => {
                const created = new Date(ticket.created_at);
                return created >= day && created < new Date(day.getTime() + 86400000);
            }).length);
        }
        const pending = tickets.filter(ticket => ticket.ticket_status !== 'Closed').length;
        const closed = tickets.length - pending;

        if (activityChart) activityChart.destroy();
        if (statusChart) statusChart.destroy();
        activityChart = new window.Chart(document.getElementById('activity-chart'), {
            type: 'line',
            data: { labels, datasets: [{ data: values, borderColor: '#007455', backgroundColor: 'rgba(0,116,85,.09)', borderWidth: 2.5, pointRadius: 4, pointHoverRadius: 6, pointBackgroundColor: '#edf2ef', pointBorderWidth: 2, fill: true, tension: .38 }] },
            options: chartOptions()
        });
        statusChart = new window.Chart(document.getElementById('status-chart'), {
            type: 'doughnut',
            data: { labels: ['Pending', 'Closed'], datasets: [{ data: [pending, closed], backgroundColor: ['#f3ad35', '#239f6b'], borderWidth: 0, hoverOffset: 3 }] },
            options: { responsive: true, maintainAspectRatio: false, cutout: '74%', plugins: { legend: { display: false }, tooltip: { ...tooltipOptions() } } }
        });
    }

    function chartOptions() {
        return {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            plugins: { legend: { display: false }, tooltip: { ...tooltipOptions() } },
            scales: {
                x: { grid: { display: false }, border: { display: false }, ticks: { color: '#8a8d96', font: { family: 'DM Sans', size: 11 } } },
                y: { beginAtZero: true, suggestedMax: 4, grid: { color: '#eef0f2' }, border: { display: false }, ticks: { precision: 0, color: '#8a8d96', font: { family: 'DM Sans', size: 11 } } }
            }
        };
    }

    function tooltipOptions() {
        return { backgroundColor: '#202127', titleFont: { family: 'DM Sans', weight: '600' }, bodyFont: { family: 'DM Sans' }, padding: 11, cornerRadius: 8, displayColors: false };
    }

    function openTicketDrawer(ticket) {
        selectedTicket = ticket;
        document.getElementById('drawer-ticket-number').textContent = ticket.ticket_number;
        document.getElementById('close-ticket-status-btn').hidden = ticket.ticket_status === 'Closed';
        const fields = [
            ['Status', statusBadge(ticket.ticket_status), true], ['Created', formatDate(ticket.created_at)],
            ['Department', ticket.department], ['Branch', ticket.branch], ['Employee', ticket.branch_employee_name],
            ['Position', ticket.position], ['Reason for ticket', ticket.reason_for_ticket], ['Quantity', ticket.qty],
            ['Responsible person', ticket.responsible_person], ['Created by', ticket.created_by_who],
            ['Closed at', ticket.closed_at ? formatDate(ticket.closed_at) : 'Not closed'],
            ['Problem explanation', ticket.problem_explanation], ['Additional details', ticket.details || 'No additional details']
        ];
        document.getElementById('drawer-body').innerHTML = fields.map(([label, value, html], index) => `
            <div class="detail-item ${index >= 11 ? 'full' : ''}">
                <span>${escapeHtml(label)}</span><div>${html ? value : escapeHtml(String(value ?? '-'))}</div>
            </div>`).join('');
        drawer.classList.add('open');
        drawerOverlay.classList.add('show');
        drawer.setAttribute('aria-hidden', 'false');
        document.body.classList.add('no-scroll');
    }

    function closeTicketDrawer() {
        drawer.classList.remove('open');
        drawerOverlay.classList.remove('show');
        drawer.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('no-scroll');
    }
    document.getElementById('close-drawer').addEventListener('click', closeTicketDrawer);
    drawerOverlay.addEventListener('click', closeTicketDrawer);

    const closeStatusModal = document.getElementById('close-status-modal');
    const closingDetails = document.getElementById('closing-details');
    const closeStatusPassword = document.getElementById('close-status-password');
    const closeStatusError = document.getElementById('close-status-error');
    const confirmCloseStatusBtn = document.getElementById('confirm-close-status');

    function openCloseStatusDialog() {
        if (!selectedTicket || selectedTicket.ticket_status === 'Closed') return;
        document.getElementById('close-status-ticket-number').textContent = selectedTicket.ticket_number;
        closingDetails.value = '';
        closeStatusPassword.value = '';
        closeStatusError.textContent = '';
        document.getElementById('closing-details-count').textContent = '0';
        closeStatusModal.classList.add('show');
        closeStatusModal.setAttribute('aria-hidden', 'false');
        window.setTimeout(() => closingDetails.focus(), 100);
    }

    function closeCloseStatusDialog() {
        closeStatusModal.classList.remove('show');
        closeStatusModal.setAttribute('aria-hidden', 'true');
        closingDetails.value = '';
        closeStatusPassword.value = '';
        closeStatusError.textContent = '';
    }

    async function closeSelectedTicketStatus() {
        const details = closingDetails.value.trim();
        if (!details) {
            closeStatusError.textContent = 'Resolution details are mandatory before closing a ticket.';
            closingDetails.focus();
            return;
        }
        if (!closeStatusPassword.value) {
            closeStatusError.textContent = 'Enter the authorization password to continue.';
            closeStatusPassword.focus();
            return;
        }
        if (!selectedTicket || !requireConfiguration()) return;

        confirmCloseStatusBtn.disabled = true;
        confirmCloseStatusBtn.innerHTML = '<span class="button-spinner"></span>Closing...';
        closeStatusError.textContent = '';
        const { data, error } = await db.rpc('close_ticket_with_password', {
            p_ticket_id: selectedTicket.id,
            p_password: closeStatusPassword.value,
            p_details: details
        });
        confirmCloseStatusBtn.disabled = false;
        confirmCloseStatusBtn.innerHTML = '<i data-lucide="circle-check-big"></i>Confirm and close';
        if (window.lucide) window.lucide.createIcons();

        if (error) {
            console.error('Protected status update error:', error);
            closeStatusError.textContent = error.message.includes('Invalid closing password')
                ? 'Incorrect password. The ticket remains Pending.'
                : error.message.includes('Could not find the function')
                    ? 'Closing is not installed in Supabase. Run supabase-password-actions-fix.sql.'
                    : `Status update failed: ${error.message}`;
            if (error.message.includes('Invalid closing password')) closeStatusPassword.select();
            return;
        }

        const closedNumber = data?.ticket_number || selectedTicket.ticket_number;
        closeCloseStatusDialog();
        closeTicketDrawer();
        selectedTicket = null;
        await loadTickets();
        showToast(`${closedNumber} was closed and the closing time was recorded.`);
    }

    document.getElementById('close-ticket-status-btn').addEventListener('click', openCloseStatusDialog);
    document.getElementById('cancel-close-status').addEventListener('click', closeCloseStatusDialog);
    confirmCloseStatusBtn.addEventListener('click', closeSelectedTicketStatus);
    closingDetails.addEventListener('input', () => {
        document.getElementById('closing-details-count').textContent = closingDetails.value.length;
    });
    closeStatusPassword.addEventListener('keydown', event => { if (event.key === 'Enter') closeSelectedTicketStatus(); });
    document.getElementById('toggle-close-password').addEventListener('click', event => {
        closeStatusPassword.type = closeStatusPassword.type === 'password' ? 'text' : 'password';
        event.currentTarget.innerHTML = closeStatusPassword.type === 'password'
            ? '<i data-lucide="eye"></i>' : '<i data-lucide="eye-off"></i>';
        if (window.lucide) window.lucide.createIcons();
    });

    const deleteModal = document.getElementById('delete-modal');
    const deletePassword = document.getElementById('delete-password');
    const deleteError = document.getElementById('delete-error');
    const confirmDeleteBtn = document.getElementById('confirm-delete');

    function openDeleteDialog() {
        if (!selectedTicket) return;
        document.getElementById('delete-ticket-number').textContent = selectedTicket.ticket_number;
        deletePassword.value = '';
        deleteError.textContent = '';
        deleteModal.classList.add('show');
        deleteModal.setAttribute('aria-hidden', 'false');
        window.setTimeout(() => deletePassword.focus(), 100);
    }

    function closeDeleteDialog() {
        deleteModal.classList.remove('show');
        deleteModal.setAttribute('aria-hidden', 'true');
        deletePassword.value = '';
        deleteError.textContent = '';
    }

    async function deleteSelectedTicket() {
        if (!selectedTicket || !deletePassword.value) {
            deleteError.textContent = 'Enter the deletion password to continue.';
            deletePassword.focus();
            return;
        }
        if (!requireConfiguration()) return;
        confirmDeleteBtn.disabled = true;
        confirmDeleteBtn.innerHTML = '<span class="button-spinner"></span>Deleting...';
        deleteError.textContent = '';

        const { data, error } = await db.rpc('delete_ticket_with_password', {
            p_ticket_id: selectedTicket.id,
            p_password: deletePassword.value,
            p_deleted_by: 'Dashboard user'
        });

        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.innerHTML = '<i data-lucide="trash-2"></i>Delete and archive';
        if (window.lucide) window.lucide.createIcons();
        if (error) {
            console.error('Protected deletion error:', error);
            deleteError.textContent = error.message.includes('Invalid deletion password')
                ? 'Incorrect password. The ticket was not deleted.'
                : error.message.includes('Could not find the function')
                    ? 'Deletion is not installed in Supabase. Run supabase-password-actions-fix.sql.'
                    : `Deletion failed: ${error.message}`;
            deletePassword.select();
            return;
        }

        const deletedNumber = data || selectedTicket.ticket_number;
        closeDeleteDialog();
        closeTicketDrawer();
        selectedTicket = null;
        await loadTickets();
        showToast(`${deletedNumber} was moved to the deletion archive.`);
    }

    document.getElementById('delete-ticket-btn').addEventListener('click', openDeleteDialog);
    document.getElementById('cancel-delete').addEventListener('click', closeDeleteDialog);
    confirmDeleteBtn.addEventListener('click', deleteSelectedTicket);
    deletePassword.addEventListener('keydown', event => { if (event.key === 'Enter') deleteSelectedTicket(); });
    document.getElementById('toggle-password').addEventListener('click', event => {
        deletePassword.type = deletePassword.type === 'password' ? 'text' : 'password';
        event.currentTarget.innerHTML = deletePassword.type === 'password'
            ? '<i data-lucide="eye"></i>' : '<i data-lucide="eye-off"></i>';
        if (window.lucide) window.lucide.createIcons();
    });

    const clearDeletedModal = document.getElementById('clear-deleted-modal');
    const clearDeletedPassword = document.getElementById('clear-deleted-password');
    const clearDeletedError = document.getElementById('clear-deleted-error');
    const confirmClearDeletedBtn = document.getElementById('confirm-clear-deleted');

    function openClearDeletedDialog() {
        if (!deletedTickets.length || !archiveReady) return;
        const count = deletedTickets.length;
        document.getElementById('clear-deleted-count').textContent = `${count} deleted ticket${count === 1 ? '' : 's'}`;
        clearDeletedPassword.value = '';
        clearDeletedError.textContent = '';
        clearDeletedModal.classList.add('show');
        clearDeletedModal.setAttribute('aria-hidden', 'false');
        window.setTimeout(() => clearDeletedPassword.focus(), 100);
    }

    function closeClearDeletedDialog() {
        clearDeletedModal.classList.remove('show');
        clearDeletedModal.setAttribute('aria-hidden', 'true');
        clearDeletedPassword.value = '';
        clearDeletedError.textContent = '';
    }

    async function clearDeletedTicketsNow() {
        if (confirmClearDeletedBtn.disabled) return;
        if (!clearDeletedPassword.value) {
            clearDeletedError.textContent = 'Enter the deletion password to continue.';
            clearDeletedPassword.focus();
            return;
        }
        if (!requireConfiguration()) return;

        confirmClearDeletedBtn.disabled = true;
        confirmClearDeletedBtn.innerHTML = '<span class="button-spinner"></span>Clearing...';
        clearDeletedError.textContent = '';
        const { data, error } = await db.rpc('clear_deleted_tickets_with_password', {
            p_password: clearDeletedPassword.value
        });
        confirmClearDeletedBtn.disabled = false;
        confirmClearDeletedBtn.innerHTML = '<i data-lucide="trash-2"></i>Clear permanently';
        if (window.lucide) window.lucide.createIcons();

        if (error) {
            console.error('Protected archive clearing error:', error);
            clearDeletedError.textContent = error.message.includes('Invalid deletion password')
                ? 'Incorrect password. The archive was not cleared.'
                : error.message.includes('Could not find the function')
                    ? 'Clear now is not installed in Supabase. Run supabase-password-actions-fix.sql.'
                    : `Archive clearing failed: ${error.message}`;
            if (error.message.includes('Invalid deletion password')) clearDeletedPassword.select();
            return;
        }

        const clearedCount = Number(data) || 0;
        closeClearDeletedDialog();
        await loadTickets();
        showToast(`${clearedCount} deleted ticket${clearedCount === 1 ? '' : 's'} permanently cleared.`);
    }

    clearDeletedBtn.addEventListener('click', openClearDeletedDialog);
    document.getElementById('cancel-clear-deleted').addEventListener('click', closeClearDeletedDialog);
    confirmClearDeletedBtn.addEventListener('click', clearDeletedTicketsNow);
    clearDeletedPassword.addEventListener('keydown', event => { if (event.key === 'Enter') clearDeletedTicketsNow(); });
    document.getElementById('toggle-clear-deleted-password').addEventListener('click', event => {
        clearDeletedPassword.type = clearDeletedPassword.type === 'password' ? 'text' : 'password';
        event.currentTarget.innerHTML = clearDeletedPassword.type === 'password'
            ? '<i data-lucide="eye"></i>' : '<i data-lucide="eye-off"></i>';
        if (window.lucide) window.lucide.createIcons();
    });
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (breakdownModal.classList.contains('show')) closeDepartmentBreakdown();
        else if (closeStatusModal.classList.contains('show')) closeCloseStatusDialog();
        else if (deleteModal.classList.contains('show')) closeDeleteDialog();
        else if (clearDeletedModal.classList.contains('show')) closeClearDeletedDialog();
        else closeTicketDrawer();
    });

    function exportCsv() {
        const rows = getFilteredTickets();
        if (!rows.length) return showToast('There are no matching tickets to export.', 'error');
        const columns = ['ticket_number', 'created_at', 'department', 'branch', 'branch_employee_name', 'position',
            'reason_for_ticket', 'qty', 'problem_explanation', 'responsible_person', 'ticket_status', 'created_by_who', 'closing_date', 'closed_at', 'details'];
        const csv = [columns.join(','), ...rows.map(ticket => columns.map(column => csvCell(ticket[column])).join(','))].join('\r\n');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        link.download = `bwinbet-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
        showToast(`${rows.length} ticket${rows.length === 1 ? '' : 's'} exported.`);
    }

    function setText(id, value) { document.getElementById(id).textContent = value; }
    function truncate(value, length) { return value && value.length > length ? `${value.slice(0, length)}...` : value || ''; }
    function escapeHtml(value) {
        const element = document.createElement('div');
        element.textContent = value ?? '-';
        return element.innerHTML;
    }
    function csvCell(value) { return `"${String(value ?? '').replaceAll('"', '""')}"`; }
    function statusBadge(status) { const closed = status === 'Closed'; return `<span class="status-badge ${closed ? 'closed' : 'pending'}"><span></span>${closed ? 'Closed' : 'Pending'}</span>`; }
    function formatDate(value) { return value ? new Intl.DateTimeFormat('en-UG', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '-'; }
    function formatDateOnly(value) { return new Intl.DateTimeFormat('en-UG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T00:00:00`)); }
    function formatRelativeDate(value) {
        if (!value) return '-';
        const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
        if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
        return formatDate(value);
    }

    function isDeletedTicketExpired(ticket) {
        if (!ticket.deleted_at) return true;
        return new Date(ticket.deleted_at).getTime() + 86400000 <= Date.now();
    }

    function formatDeletionExpiry(value) {
        const remaining = new Date(value).getTime() + 86400000 - Date.now();
        if (remaining <= 0) return 'Expired';
        const hours = Math.floor(remaining / 3600000);
        const minutes = Math.max(1, Math.ceil((remaining % 3600000) / 60000));
        return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
    }

    searchInput.addEventListener('input', renderTickets);
    deletedSearchInput.addEventListener('input', renderDeletedTickets);
    statusFilter.addEventListener('change', renderTickets);
    departmentFilter.addEventListener('change', renderTickets);
    document.getElementById('refresh-tickets-btn').addEventListener('click', () => loadTickets(true));
    document.getElementById('refresh-deleted-btn').addEventListener('click', () => loadTickets(true));
    document.getElementById('global-refresh').addEventListener('click', () => loadTickets(true));
    document.getElementById('export-tickets').addEventListener('click', exportCsv);

    window.setInterval(() => {
        const activeArchive = deletedTickets.filter(ticket => !isDeletedTicketExpired(ticket));
        const changed = activeArchive.length !== deletedTickets.length;
        deletedTickets = activeArchive;
        if (changed || document.getElementById('deleted-view').classList.contains('active')) {
            renderDeletedTickets();
            document.getElementById('nav-deleted-count').textContent = deletedTickets.length > 999 ? '999+' : deletedTickets.length;
        }
    }, 30000);

    async function initialiseDashboard() {
        const connected = await checkConnection();
        if (connected) await loadTickets();
        else renderAll();
    }

    async function enterAuthenticatedApp(session) {
        authScreen.classList.add('hidden');
        mainApp.classList.remove('app-locked');
        document.getElementById('staff-name').textContent = session.user.user_metadata?.full_name || 'Bwinbet Staff';
        document.getElementById('staff-email').textContent = session.user.email || 'Authenticated';
        if (!dashboardStarted) {
            dashboardStarted = true;
            await initialiseDashboard();
        }
    }

    function showLoginScreen() {
        mainApp.classList.add('app-locked');
        authScreen.classList.remove('hidden');
        dashboardStarted = false;
        tickets = [];
        deletedTickets = [];
        loginForm.reset();
        loginError.textContent = '';
        window.setTimeout(() => document.getElementById('login-email').focus(), 80);
    }

    loginForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (!db) {
            loginError.textContent = 'Supabase is not configured.';
            return;
        }
        loginSubmit.disabled = true;
        loginSubmit.innerHTML = '<span class="button-spinner"></span>Signing in...';
        loginError.textContent = '';
        const { data, error } = await db.auth.signInWithPassword({
            email: document.getElementById('login-email').value.trim(),
            password: document.getElementById('login-password').value
        });
        loginSubmit.disabled = false;
        loginSubmit.innerHTML = '<i data-lucide="log-in"></i>Sign in securely';
        if (window.lucide) window.lucide.createIcons();
        if (error) {
            loginError.textContent = error.message === 'Invalid login credentials'
                ? 'Incorrect email or password.' : error.message;
            return;
        }
        if (data.session) await enterAuthenticatedApp(data.session);
    });

    document.getElementById('toggle-login-password').addEventListener('click', event => {
        const password = document.getElementById('login-password');
        password.type = password.type === 'password' ? 'text' : 'password';
        event.currentTarget.innerHTML = password.type === 'password'
            ? '<i data-lucide="eye"></i>' : '<i data-lucide="eye-off"></i>';
        if (window.lucide) window.lucide.createIcons();
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
        if (!window.confirm('Sign out of the Bwinbet Support Desk?')) return;
        await db.auth.signOut();
        showLoginScreen();
    });

    async function bootstrapAuthentication() {
        if (!db) {
            showLoginScreen();
            loginError.textContent = 'Supabase configuration is missing.';
            return;
        }
        const { data, error } = await db.auth.getSession();
        if (error) {
            showLoginScreen();
            loginError.textContent = error.message;
            return;
        }
        if (data.session) await enterAuthenticatedApp(data.session);
        else showLoginScreen();

        db.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT' || !session) showLoginScreen();
        });
    }

    bootstrapAuthentication();
});
