
(() => {

    if (document.getElementById('actionCenter')) return;

    const panel = document.createElement('section');

    panel.id = 'actionCenter';

    panel.innerHTML = `
        <div class="ac-header">
            <div>
                <div class="ac-label">DAILY WORKSPACE</div>
                <h2>Action Center</h2>
                <p>Your next steps, organized by priority.</p>
            </div>

            <button type="button" id="acRefresh">
                Refresh
            </button>
        </div>

        <div class="ac-stats">
            <div class="ac-stat ac-red">
                <span>Follow-ups due</span>
                <strong id="acFollow">0</strong>
            </div>

            <div class="ac-stat ac-purple">
                <span>Interviews</span>
                <strong id="acInterview">0</strong>
            </div>

            <div class="ac-stat ac-orange">
                <span>Assessments</span>
                <strong id="acAssessment">0</strong>
            </div>
        </div>

        <div class="ac-list" id="acList" aria-live="polite">
            Loading priorities...
        </div>

        <button type="button" id="acMore" hidden>
            Show all tasks
        </button>
    `;

    const target = Array.from(
        document.querySelectorAll('h2,h3,h4')
    ).find(el =>
        el.textContent.trim().toLowerCase() ===
        'application status overview'
    );

    const container = target?.closest(
        'section, .panel, .card, .dashboard-panel'
    );

    if (container && !container.matches('main,body')) {
        container.before(panel);
    } else if (target) {
        target.parentElement.before(panel);
    } else {
        const main = document.querySelector(
            'main, .main-content, .dashboard-content'
        );

        if (main) {
            main.appendChild(panel);
        } else {
            document.body.appendChild(panel);
        }
    }

    const get = id => panel.querySelector('#' + id);

    let tasks = [];
    let expanded = false;

    function daysSince(value) {

        if (!value) return null;

        const match = String(value).match(
            /^(\d{4})-(\d{2})-(\d{2})/
        );

        if (!match) return null;

        const date = Date.UTC(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3])
        );

        const now = new Date();

        const today = Date.UTC(
            now.getFullYear(),
            now.getMonth(),
            now.getDate()
        );

        return Math.floor((today - date) / 86400000);
    }

    function createText(tag, className, text) {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        return el;
    }

    function renderTasks() {

        const list = get('acList');

        list.replaceChildren();

        if (!tasks.length) {

            list.append(
                createText(
                    'div',
                    'ac-empty',
                    'You are all caught up! No pending priorities detected.'
                )
            );

            get('acMore').hidden = true;
            return;
        }

        const visible = expanded ? tasks : tasks.slice(0, 3);

        for (const task of visible) {

            const row = document.createElement('div');
            row.className = 'ac-task';

            const info = document.createElement('div');

            info.append(
                createText('strong', 'ac-title', task.title)
            );

            info.append(
                createText(
                    'p',
                    'ac-description',
                    task.company + ' - ' + task.role
                )
            );

            info.append(
                createText('p', 'ac-detail', task.detail)
            );

            const badge = createText(
                'span',
                'ac-badge ac-' + task.priority,
                task.priority.toUpperCase()
            );

            row.append(info, badge);
            list.appendChild(row);
        }

        get('acMore').hidden = tasks.length <= 3;

        get('acMore').textContent = expanded
            ? 'Show fewer tasks'
            : 'Show all ' + tasks.length + ' tasks';
    }

    async function loadActions() {

        const button = get('acRefresh');

        button.disabled = true;
        button.textContent = 'Updating...';

        try {

            const response = await fetch('/applications', {
                credentials: 'same-origin',
                cache: 'no-store'
            });

            if (!response.ok) {
                throw new Error(
                    'Unable to load applications. Status ' +
                    response.status
                );
            }

            const data = await response.json();

            const applications = Array.isArray(data)
                ? data
                : data.items || data.applications || data.results;

            if (!Array.isArray(applications)) {
                throw new Error('Unexpected application response.');
            }

            tasks = [];

            let follow = 0;
            let interviews = 0;
            let assessments = 0;

            for (const app of applications) {

                const status = String(
                    app.status || ''
                ).toLowerCase().trim();

                const age = daysSince(app.applied_date);

                const base = {
                    company: app.company || 'Unknown company',
                    role: app.role || 'Position',
                    age: age || 0
                };

                if (status === 'applied' &&
                    age !== null && age >= 7) {

                    follow++;

                    tasks.push({
                        ...base,
                        title: 'Consider sending a follow-up',
                        detail: 'Applied ' + age + ' days ago',
                        priority: age >= 14 ? 'high' : 'medium',
                        rank: age >= 14 ? 1 : 3
                    });
                }

                if (status === 'interview') {

                    interviews++;

                    tasks.push({
                        ...base,
                        title: 'Prepare for your interview',
                        detail: 'Review the role and practice relevant questions.',
                        priority: 'high',
                        rank: 1
                    });
                }

                if (status === 'assessment') {

                    assessments++;

                    tasks.push({
                        ...base,
                        title: 'Review pending assessment',
                        detail: 'Check the submission deadline and instructions.',
                        priority: 'medium',
                        rank: 2
                    });
                }
            }

            tasks.sort(
                (a, b) => a.rank - b.rank || b.age - a.age
            );

            get('acFollow').textContent = follow;
            get('acInterview').textContent = interviews;
            get('acAssessment').textContent = assessments;

            renderTasks();

        } catch (error) {

            get('acList').textContent = error.message;
            get('acMore').hidden = true;

        } finally {

            button.disabled = false;
            button.textContent = 'Refresh';
        }
    }

    get('acRefresh').onclick = loadActions;

    get('acMore').onclick = () => {
        expanded = !expanded;
        renderTasks();
    };

    loadActions();

    window.addEventListener('focus', loadActions);

})();
