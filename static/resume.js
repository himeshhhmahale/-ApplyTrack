
(() => {
    if (document.getElementById('resumeLauncher')) return;

    const launcher = document.createElement('button');
    launcher.id = 'resumeLauncher';
    launcher.type = 'button';
    launcher.textContent = 'Resume Lab';

    const dialog = document.createElement('dialog');
    dialog.id = 'resumeDialog';
    dialog.setAttribute('aria-labelledby', 'resumeTitle');

    dialog.innerHTML = `
        <div class="r-header">
            <div>
                <div class="r-label">APPLYTRACK INTELLIGENCE</div>
                <h2 id="resumeTitle">Resume Intelligence</h2>
                <p class="r-muted">
                    Discover your skills and track your resume versions.
                </p>
            </div>
            <button class="r-close" aria-label="Close">&times;</button>
        </div>

        <div class="r-stats">
            <div class="r-stat">
                <strong id="rTotal">0</strong>
                <p class="r-muted">Resumes analyzed</p>
            </div>

            <div class="r-stat">
                <strong id="rSkills">0</strong>
                <p class="r-muted">Unique skills</p>
            </div>
        </div>

        <div class="r-drop" id="rDrop">
            <h3>Drop your resume here</h3>
            <p class="r-muted">PDF or DOCX &middot; Maximum 5 MB</p>

            <input type="file" id="rFile" accept=".pdf,.docx" hidden>

            <button class="r-upload" id="rUpload">
                Choose Resume
            </button>

            <p class="r-muted">
                Only detected skills and file details are saved.
            </p>
        </div>

        <p id="rMessage" class="r-message" role="status"></p>

        <h3 class="r-history">Resume History</h3>
        <div id="rHistory"></div>
    `;

    document.body.append(launcher, dialog);

    const find = selector => dialog.querySelector(selector);

    const fileInput = find('#rFile');
    const uploadButton = find('#rUpload');
    const drop = find('#rDrop');
    const history = find('#rHistory');

    let uploading = false;

    function message(text, error = false) {
        const box = find('#rMessage');
        box.textContent = text;
        box.classList.toggle('r-error', error);
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'same-origin',
            cache: 'no-store',
            ...options
        });

        const data = await response.json().catch(() => ({}));

        if (response.status === 401) {
            throw new Error('Please log in again.');
        }

        if (!response.ok) {
            throw new Error(
                typeof data.detail === 'string'
                    ? data.detail
                    : 'Request failed: ' + response.status
            );
        }

        return data;
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        element.className = className;
        element.textContent = text;
        return element;
    }

    async function loadResumes() {
        history.textContent = 'Loading resumes...';

        try {
            const resumes = await request('/resumes');

            if (!Array.isArray(resumes)) {
                throw new Error('Unexpected resume response.');
            }

            history.replaceChildren();

            find('#rTotal').textContent = resumes.length;

            const uniqueSkills = new Set(
                resumes.flatMap(item => item.skills || [])
            );

            find('#rSkills').textContent = uniqueSkills.size;

            if (!resumes.length) {
                history.append(
                    createElement(
                        'p',
                        'r-muted',
                        'Upload your first resume to get started.'
                    )
                );
                return;
            }

            for (const resume of resumes) {
                const card = document.createElement('div');
                card.className = 'r-card';

                const row = document.createElement('div');
                row.className = 'r-row';

                const info = document.createElement('div');

                info.append(
                    createElement('div', 'r-name', resume.file_name)
                );

                const size = (resume.file_size / 1024).toFixed(1);
                const date = new Date(
                    resume.created_at
                ).toLocaleDateString();

                info.append(
                    createElement(
                        'p',
                        'r-muted',
                        size + ' KB - ' + date + ' - ' +
                        (resume.skills || []).length + ' skills'
                    )
                );

                const remove = createElement(
                    'button',
                    'r-delete',
                    'Delete'
                );

                remove.onclick = async () => {
                    if (!confirm('Delete this resume analysis?')) return;

                    remove.disabled = true;

                    try {
                        await request('/resumes/' + resume.id, {
                            method: 'DELETE'
                        });

                        message('Resume deleted successfully.');
                        await loadResumes();

                    } catch (error) {
                        message(error.message, true);
                    } finally {
                        remove.disabled = false;
                    }
                };

                row.append(info, remove);

                const tags = document.createElement('div');
                tags.className = 'r-tags';

                for (const skill of resume.skills || []) {
                    tags.append(
                        createElement('span', 'r-tag', skill)
                    );
                }

                if (!tags.children.length) {
                    tags.append(
                        createElement(
                            'p',
                            'r-muted',
                            'No matching skills detected.'
                        )
                    );
                }

                card.append(row, tags);
                card.append(createJobMatcher(resume));
                card.append(createInterviewStudio(resume));
                history.append(card);
            }

        } catch (error) {
            history.textContent = '';
            message(error.message, true);
        }
    }

    async function upload(file) {
        if (!file || uploading) return;

        if (!/\.(pdf|docx)$/i.test(file.name)) {
            message('Please select a PDF or DOCX file.', true);
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            message('File must be smaller than 5 MB.', true);
            return;
        }

        uploading = true;
        uploadButton.disabled = true;
        uploadButton.textContent = 'Analyzing...';

        message('Reading your resume...');

        try {
            const form = new FormData();
            form.append('file', file);

            const result = await request('/resumes/upload', {
                method: 'POST',
                body: form
            });

            message(
                'Resume analyzed successfully! ' +
                result.skills_count + ' skills detected.'
            );

            await loadResumes();

        } catch (error) {
            message(error.message, true);

        } finally {
            uploading = false;
            uploadButton.disabled = false;
            uploadButton.textContent = 'Choose Resume';
            fileInput.value = '';
        }
    }

    launcher.onclick = () => {
        dialog.showModal();
        message('');
        loadResumes();
    };

    find('.r-close').onclick = () => dialog.close();

    uploadButton.onclick = () => fileInput.click();

    fileInput.onchange = () => upload(fileInput.files[0]);

    drop.ondragover = event => {
        event.preventDefault();
        drop.classList.add('r-active');
    };

    drop.ondragleave = () => {
        drop.classList.remove('r-active');
    };

    drop.ondrop = event => {
        event.preventDefault();
        drop.classList.remove('r-active');
        upload(event.dataTransfer.files[0]);
    };
})();


function createJobMatcher(resume) {

    const skillLibrary = ["Python", "JavaScript", "Java", "C++", "C#", "HTML", "CSS", "React", "Angular", "Vue", "Node.js", "FastAPI", "Django", "Flask", "SQL", "MySQL", "PostgreSQL", "SQLite", "MongoDB", "Firebase", "Git", "GitHub", "Docker", "Kubernetes", "AWS", "Azure", "Machine Learning", "Deep Learning", "AI", "Pandas", "NumPy", "TensorFlow", "PyTorch", "Power BI", "Excel", "Tableau", "Figma", "UI/UX", "Photoshop", "TypeScript", "Tailwind CSS", "Bootstrap", "REST API", "Linux", "Data Analysis", "Communication", "Leadership", "Teamwork"];

    const box = document.createElement('div');
    box.className = 'jm-box';

    box.innerHTML = `
        <button type="button" class="jm-toggle">
            Check Job Compatibility
        </button>

        <div class="jm-panel" hidden>
            <h3>Job Compatibility</h3>

            <p class="r-muted">
                Paste the job description to compare recognized skills.
            </p>

            <textarea
                class="jm-input"
                maxlength="30000"
                aria-label="Job description"
                placeholder="Paste job description here..."
            ></textarea>

            <button type="button" class="jm-analyze">
                Analyze Match
            </button>

            <div class="jm-result" aria-live="polite"></div>
        </div>
    `;

    const panel = box.querySelector('.jm-panel');
    const input = box.querySelector('.jm-input');
    const result = box.querySelector('.jm-result');
    const toggle = box.querySelector('.jm-toggle');

    toggle.setAttribute('aria-expanded', 'false');

    toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        toggle.setAttribute('aria-expanded', String(!panel.hidden));

        toggle.textContent = panel.hidden
            ? 'Check Job Compatibility'
            : 'Close Job Matcher';

        if (!panel.hidden) input.focus();
    };

    function addText(tag, className, text) {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        result.appendChild(el);
        return el;
    }

    function addSkills(title, skills, type) {
        addText('h4', 'jm-heading', title);

        const group = document.createElement('div');
        group.className = 'jm-tags';

        for (const skill of skills) {
            const badge = document.createElement('span');
            badge.className = type;
            badge.textContent = skill;
            group.appendChild(badge);
        }

        if (!skills.length) {
            group.textContent = 'None';
        }

        result.appendChild(group);
    }

    box.querySelector('.jm-analyze').onclick = () => {

        const description = input.value.trim();
        result.replaceChildren();

        if (description.length < 15) {
            addText('p', 'r-error', 'Enter a job description.');
            return;
        }

        const required = skillLibrary.filter(skill => {
            const escaped = skill.replace(
                /[.*+?^${}()|[\]\\]/g,
                '\\$&'
            );

            return new RegExp(
                '(^|[^\\w])' + escaped + '(?=$|[^\\w])',
                'i'
            ).test(description);
        });

        if (!required.length) {
            addText(
                'p',
                'r-muted',
                'No recognized skills found. Try a more detailed description.'
            );
            return;
        }

        const known = new Set(
            (resume.skills || []).map(s => s.toLowerCase())
        );

        const matched = required.filter(
            s => known.has(s.toLowerCase())
        );

        const missing = required.filter(
            s => !known.has(s.toLowerCase())
        );

        const score = Math.round(
            matched.length / required.length * 100
        );

        addText('div', 'jm-score', score + '%');

        addText(
            'p',
            'jm-caption',
            'Skill Match Score'
        );

        const progress = document.createElement('progress');
        progress.className = 'jm-progress';
        progress.max = 100;
        progress.value = score;
        progress.setAttribute('aria-label', 'Skill match percentage');

        result.appendChild(progress);

        addText(
            'p',
            'r-muted',
            matched.length + ' of ' + required.length +
            ' recognized job skills matched.'
        );

        let rating;

        if (score >= 80) {
            rating = 'Strong skill overlap';
        } else if (score >= 60) {
            rating = 'Good skill overlap';
        } else if (score >= 40) {
            rating = 'Moderate skill overlap';
        } else {
            rating = 'Limited skill overlap';
        }

        addText('h3', 'jm-rating', rating);

        addSkills(
            'Matched Skills',
            matched,
            'jm-matched'
        );

        addSkills(
            'Missing Skills',
            missing,
            'jm-missing'
        );

        addText(
            'h4',
            'jm-heading',
            'Recommended Actions'
        );

        if (missing.length) {
            addText(
                'p',
                'jm-advice',
                'Review these skills first: ' +
                missing.slice(0, 3).join(', ') + '.'
            );

            addText(
                'p',
                'jm-advice',
                'If you already have these skills, demonstrate them through relevant projects and measurable results.'
            );
        }

        if (matched.length) {
            addText(
                'p',
                'jm-advice',
                'Highlight your experience with ' +
                matched.slice(0, 3).join(', ') +
                ' in your resume.'
            );
        }

        if (score === 100) {
            addText(
                'p',
                'jm-advice',
                'All recognized skills matched. Review experience and education requirements before applying.'
            );
        }

        addText(
            'p',
            'r-muted',
            'This score measures keyword overlap only. It does not predict selection or ATS acceptance.'
        );
    };

    return box;
}


function installResumeNavigation() {

    const launcher = document.getElementById('resumeLauncher');

    if (!launcher) {
        console.error('Resume launcher was not created.');
        return;
    }

    const items = document.querySelectorAll(
        'aside a, aside button, nav a, nav button, .sidebar a, .sidebar button'
    );

    const insights = Array.from(items).find(item =>
        item.textContent.trim().toLowerCase()
        .includes('career insights')
    );

    if (insights) {

        launcher.className = 'resume-sidebar-button';

        launcher.innerHTML = `
            <svg width="20" height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="8" y1="13" x2="16" y2="13"/>
                <line x1="8" y1="17" x2="14" y2="17"/>
            </svg>
            <span>Resume Lab</span>
        `;

        if (insights.parentElement.tagName === 'LI') {
            const wrapper = document.createElement('li');
            wrapper.appendChild(launcher);
            insights.parentElement.after(wrapper);
        } else {
            insights.after(launcher);
        }

    } else {
        launcher.className = 'resume-fallback-button';
    }
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        installResumeNavigation
    );
} else {
    installResumeNavigation();
}


function createInterviewStudio(resume) {

    const box = document.createElement('div');
    box.className = 'iv-box';

    const bank = {
        Python: [
            'What is the difference between a list and a tuple?',
            'Explain mutability, syntax, and when you would use each.'
        ],
        JavaScript: [
            'How does the JavaScript event loop work?',
            'Discuss the call stack, asynchronous operations, tasks and microtasks.'
        ],
        React: [
            'What is the difference between state and props?',
            'Explain component ownership, data flow and re-rendering.'
        ],
        FastAPI: [
            'How does dependency injection work in FastAPI?',
            'Explain Depends, reusable dependencies and database sessions.'
        ],
        SQL: [
            'What is the difference between INNER JOIN and LEFT JOIN?',
            'Use two example tables and explain unmatched rows.'
        ],
        Git: [
            'What is the difference between merge and rebase?',
            'Explain commit history and when each approach is appropriate.'
        ],
        Docker: [
            'What is the difference between an image and a container?',
            'Explain image layers and running container instances.'
        ],
        HTML: [
            'Why is semantic HTML important?',
            'Discuss accessibility, document structure and maintainability.'
        ],
        CSS: [
            'When would you use Flexbox instead of Grid?',
            'Explain one-dimensional and two-dimensional layouts.'
        ],
        Figma: [
            'How would you build a reusable design system?',
            'Discuss components, variants, variables and documentation.'
        ],
        'UI/UX': [
            'How do you validate a design decision?',
            'Describe user research, usability testing and measurable results.'
        ],
        Java: [
            'Explain the four pillars of object-oriented programming.',
            'Cover encapsulation, inheritance, polymorphism and abstraction.'
        ],
        AWS: [
            'How would you deploy a web application on AWS?',
            'Discuss compute, storage, networking, monitoring and access controls.'
        ]
    };

    const questions = [];

    for (const skill of resume.skills || []) {

        const item = bank[skill];

        questions.push({
            category: skill,
            question: item
                ? item[0]
                : `How have you used ${skill} in a real project?`,
            hint: item
                ? item[1]
                : 'Explain the problem, your approach, challenges and results.'
        });
    }

    questions.push(
        {
            category: 'HR',
            question: 'Tell me about yourself.',
            hint: 'Summarize your background, strongest skills, projects and career goals.'
        },
        {
            category: 'HR',
            question: 'Why should we hire you?',
            hint: 'Connect your experience and achievements with the role.'
        },
        {
            category: 'Behavioral',
            question: 'Describe a difficult problem you solved.',
            hint: 'Use the STAR method: Situation, Task, Action and Result.'
        },
        {
            category: 'Behavioral',
            question: 'Tell me about a mistake and what you learned.',
            hint: 'Explain your responsibility, correction and learning.'
        },
        {
            category: 'Project',
            question: 'Explain your strongest project from start to finish.',
            hint: 'Cover the problem, architecture, features, challenges and impact.'
        },
        {
            category: 'Career',
            question: 'Where do you see yourself in five years?',
            hint: 'Discuss realistic goals and your professional development.'
        }
    );

    box.innerHTML = `
        <button type="button" class="iv-open">
            Start Interview Practice
        </button>

        <div class="iv-panel" hidden>
            <div class="iv-top">
                <strong>Interview Studio</strong>
                <span class="iv-count"></span>
            </div>

            <progress class="iv-progress"
                aria-label="Practice progress"></progress>

            <div class="iv-category"></div>

            <h3 class="iv-question"></h3>

            <textarea
                class="iv-answer"
                placeholder="Practice your answer here..."
                aria-label="Your practice answer"
            ></textarea>

            <button type="button" class="iv-hint-btn">
                Show Answer Guidance
            </button>

            <div class="iv-hint" hidden></div>

            <div class="iv-controls">
                <button type="button" class="iv-prev">
                    Previous
                </button>

                <button type="button" class="iv-next">
                    Next Question
                </button>
            </div>

            <p class="iv-status" role="status"></p>
        </div>
    `;

    const get = selector => box.querySelector(selector);

    let current = 0;
    const answers = {};
    const practiced = new Set();

    function render() {

        const item = questions[current];

        get('.iv-category').textContent = item.category;

        get('.iv-question').textContent = item.question;

        get('.iv-count').textContent =
            `${current + 1} / ${questions.length}`;

        get('.iv-progress').max = questions.length;
        get('.iv-progress').value = practiced.size;

        get('.iv-answer').value = answers[current] || '';

        get('.iv-hint').hidden = true;
        get('.iv-hint').textContent = item.hint;

        get('.iv-hint-btn').textContent = 'Show Answer Guidance';

        get('.iv-prev').disabled = current === 0;

        get('.iv-next').textContent =
            current === questions.length - 1
                ? 'Finish Practice'
                : 'Next Question';

        get('.iv-status').textContent =
            `${practiced.size} of ${questions.length} questions practiced`;
    }

    get('.iv-open').onclick = () => {

        const panel = get('.iv-panel');

        panel.hidden = !panel.hidden;

        get('.iv-open').textContent = panel.hidden
            ? 'Start Interview Practice'
            : 'Close Interview Practice';

        render();
    };

    get('.iv-answer').oninput = event => {

        answers[current] = event.target.value;

        if (event.target.value.trim()) {
            practiced.add(current);
        } else {
            practiced.delete(current);
        }

        get('.iv-progress').value = practiced.size;

        get('.iv-status').textContent =
            `${practiced.size} of ${questions.length} questions practiced`;
    };

    get('.iv-hint-btn').onclick = () => {

        const hint = get('.iv-hint');

        hint.hidden = !hint.hidden;

        get('.iv-hint-btn').textContent = hint.hidden
            ? 'Show Answer Guidance'
            : 'Hide Answer Guidance';
    };

    get('.iv-prev').onclick = () => {
        if (current > 0) {
            current--;
            render();
        }
    };

    get('.iv-next').onclick = () => {

        if (current < questions.length - 1) {
            current++;
            render();
        } else {
            const percentage = Math.round(
                practiced.size / questions.length * 100
            );

            get('.iv-status').textContent =
                `Practice finished! ${percentage}% completed. ` +
                `${practiced.size} questions answered.`;
        }
    };

    render();

    return box;
}
