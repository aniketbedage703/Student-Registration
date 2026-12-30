const API_BASE = window.STUDENT_API_BASE || (
  window.location.port === "5500"
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : window.location.origin
);

function showMessage(element, message, success = false) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("success", success);
}

async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error("Cannot connect to the API. Start the backend in the backend folder with: python -m uvicorn main:app --reload");
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response. Please try again.");
  }
  if (!response.ok) {
    const detail = Array.isArray(body.detail)
      ? body.detail.map((item) => `${item.loc?.slice(-1)[0] || "Field"}: ${item.msg}`).join(" ")
      : body.detail || "The request could not be completed.";
    throw new Error(detail);
  }
  return body;
}

function initializeNavigation() {
  const toggle = document.querySelector(".menu-toggle");
  const navigation = document.querySelector(".site-nav");
  if (!toggle || !navigation) return;
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    navigation.classList.toggle("is-open", open);
  });
}

async function loadCourses() {
  const courseList = document.querySelector("#course-list");
  const courseSelect = document.querySelector("#course-select");
  if (!courseList && !courseSelect) return;

  try {
    const courses = await apiRequest("/api/courses");
    if (courseList) {
      courseList.replaceChildren();
      courses.forEach((course) => {
        const card = document.createElement("article");
        card.className = "course-card";
        const meta = document.createElement("p");
        meta.className = "course-meta";
        meta.textContent = `${course.duration} · Demonstration course`;
        const name = document.createElement("h3");
        name.textContent = course.course_name;
        const eligibility = document.createElement("p");
        eligibility.textContent = course.eligibility;
        card.append(meta, name, eligibility);
        courseList.append(card);
      });
    }
    if (courseSelect) {
      courseSelect.replaceChildren(new Option("Choose a demonstration course", ""));
      courses.forEach((course) => courseSelect.add(new Option(course.course_name, course.course_name)));
    }
  } catch (error) {
    if (courseList) {
      const message = document.createElement("p");
      message.className = "muted";
      message.textContent = error.message;
      courseList.replaceChildren(message);
    }
    if (courseSelect) {
      courseSelect.replaceChildren(new Option("Courses unavailable — check the backend", ""));
    }
  }
}

function initializeAcademicYear() {
  const select = document.querySelector('[name="academic_year"]');
  if (!select) return;
  const year = new Date().getFullYear();
  for (let offset = 0; offset < 3; offset += 1) {
    const start = year + offset;
    select.add(new Option(`${start}-${start + 1}`, `${start}-${start + 1}`));
  }
  const passingYear = document.querySelector('[name="passing_year"]');
  if (passingYear) passingYear.max = String(year);
  const dob = document.querySelector('[name="date_of_birth"]');
  if (dob) dob.max = new Date().toISOString().split("T")[0];

  const scoreType = document.querySelector("#score-type");
  const score = document.querySelector("#academic-score");
  if (scoreType && score) {
    scoreType.addEventListener("change", () => {
      const isCgpa = scoreType.value === "CGPA";
      score.max = isCgpa ? "10" : "100";
      score.placeholder = isCgpa ? "0 to 10" : "0 to 100";
      score.value = "";
    });
  }
}

function renderDefinitionList(target, items) {
  target.replaceChildren();
  items.forEach(([label, value]) => {
    const wrapper = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    wrapper.append(term, description);
    target.append(wrapper);
  });
}

function initializeRegistrationForm() {
  const form = document.querySelector("#registration-form");
  if (!form) return;
  const message = document.querySelector("#registration-message");
  const formSection = document.querySelector("#registration-form-section");
  const confirmation = document.querySelector("#registration-confirmation");
  const detailsList = document.querySelector("#receipt-details");
  let submittedRegistration = null;

  form.addEventListener("reset", () => showMessage(message, ""));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    showMessage(message, "Submitting your demonstration registration…");
    const data = Object.fromEntries(new FormData(form).entries());
    delete data.student_id_display;
    data.passing_year = Number(data.passing_year);
    data.academic_score = Number(data.academic_score);
    try {
      const result = await apiRequest("/api/register", {
        method: "POST",
        body: JSON.stringify(data),
      });
      submittedRegistration = result.registration;
      document.querySelector("#confirmation-message").textContent = result.message;
      renderDefinitionList(detailsList, [
        ["Registration ID", submittedRegistration.registration_id],
        ["Demo student ID", submittedRegistration.student_id],
        ["Full name", submittedRegistration.full_name],
        ["Email", submittedRegistration.email],
        ["Course", submittedRegistration.course_applying_for],
        ["Academic year", submittedRegistration.academic_year],
        ["Status", submittedRegistration.registration_status],
      ]);
      formSection.hidden = true;
      confirmation.hidden = false;
      showMessage(message, "");
      confirmation.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      showMessage(message, error.message);
    }
  });

  document.querySelector("#print-receipt")?.addEventListener("click", () => window.print());
  document.querySelector("#new-registration")?.addEventListener("click", () => {
    form.reset();
    formSection.hidden = false;
    confirmation.hidden = true;
    submittedRegistration = null;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function initializeLookup() {
  const form = document.querySelector("#lookup-form");
  if (!form) return;
  const message = document.querySelector("#lookup-message");
  const result = document.querySelector("#registration-result");
  const details = document.querySelector("#registration-details");
  const badge = document.querySelector("#status-badge");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    result.hidden = true;
    showMessage(message, "Searching demonstration records…");
    const registrationId = new FormData(form).get("registration_id").trim();
    try {
      const record = await apiRequest(`/api/registration/${encodeURIComponent(registrationId)}`);
      showMessage(message, "");
      badge.textContent = record.registration_status;
      badge.className = `status-badge status-${record.registration_status.toLowerCase().replaceAll(" ", "-")}`;
      renderDefinitionList(details, [
        ["Registration ID", record.registration_id],
        ["Student name", record.full_name],
        ["Email", record.email],
        ["Course", record.course_applying_for],
        ["Academic year", record.academic_year],
        ["Status", record.registration_status],
      ]);
      result.hidden = false;
    } catch (error) {
      showMessage(message, error.message);
    }
  });
}

function initializeChat() {
  const form = document.querySelector("#chat-form");
  if (!form) return;
  const input = document.querySelector("#chat-input");
  const history = document.querySelector("#chat-history");
  const status = document.querySelector("#chat-status");

  function appendMessage(text, role) {
    const wrapper = document.createElement("div");
    wrapper.className = `chat-message ${role}-message`;
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    wrapper.append(paragraph);
    history.append(wrapper);
    history.scrollTop = history.scrollHeight;
  }

  async function sendQuestion(question) {
    const trimmed = question.trim();
    if (!trimmed) return;
    appendMessage(trimmed, "user");
    input.value = "";
    input.disabled = true;
    const sendButton = form.querySelector('button[type="submit"]');
    sendButton.disabled = true;
    showMessage(status, "Assistant is preparing an answer…");
    try {
      const result = await apiRequest("/api/chat", {
        method: "POST",
        body: JSON.stringify({ question: trimmed }),
      });
      appendMessage(result.answer, "assistant");
      showMessage(status, result.ai_available ? "AI assistant" : "Demonstration guidance");
    } catch (error) {
      appendMessage(error.message, "assistant");
      showMessage(status, "Please check the connection and try again.");
    } finally {
      input.disabled = false;
      sendButton.disabled = false;
      input.focus();
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendQuestion(input.value);
  });
  document.querySelectorAll("[data-question]").forEach((button) => {
    button.addEventListener("click", () => sendQuestion(button.dataset.question));
  });
  document.querySelector("#clear-chat")?.addEventListener("click", () => {
    history.replaceChildren();
    const welcome = document.createElement("div");
    welcome.className = "chat-message assistant-message";
    const paragraph = document.createElement("p");
    paragraph.textContent = "Hello! I can help with registration steps, available courses, eligibility, and required documents. What would you like to know?";
    welcome.append(paragraph);
    history.append(welcome);
    showMessage(status, "");
    input.focus();
  });
}

initializeNavigation();
initializeAcademicYear();
loadCourses();
initializeRegistrationForm();
initializeLookup();
initializeChat();
