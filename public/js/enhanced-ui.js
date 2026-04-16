// Enhanced UI functionality for BSA SmartStock

// Loading states
function showLoading(element) {
  element.innerHTML = '<div class="flex items-center justify-center"><div class="spinner mr-2"></div>Loading...</div>';
  element.disabled = true;
}

function hideLoading(element, originalText) {
  element.innerHTML = originalText;
  element.disabled = false;
}

// Enhanced form validation
function validateForm(form) {
  const inputs = form.querySelectorAll('input[required], select[required], textarea[required]');
  let isValid = true;

  inputs.forEach(input => {
    if (!input.value.trim()) {
      input.classList.add('border-red-500', 'focus:ring-red-500');
      isValid = false;
    } else {
      input.classList.remove('border-red-500', 'focus:ring-red-500');
    }
  });

  return isValid;
}

// Auto-save functionality for forms
function enableAutoSave(form, key) {
  const inputs = form.querySelectorAll('input, select, textarea');

  function saveData() {
    const data = {};
    inputs.forEach(input => {
      data[input.name] = input.value;
    });
    localStorage.setItem(`autosave_${key}`, JSON.stringify(data));
  }

  function loadData() {
    const saved = localStorage.getItem(`autosave_${key}`);
    if (saved) {
      const data = JSON.parse(saved);
      inputs.forEach(input => {
        if (data[input.name]) {
          input.value = data[input.name];
        }
      });
    }
  }

  inputs.forEach(input => {
    input.addEventListener('input', saveData);
  });

  loadData();
}

// Enhanced search functionality
function enableSearch(searchInput, itemsContainer, itemSelector = '.searchable-item') {
  searchInput.addEventListener('input', function() {
    const query = this.value.toLowerCase();
    const items = itemsContainer.querySelectorAll(itemSelector);

    items.forEach(item => {
      const text = item.textContent.toLowerCase();
      const matches = text.includes(query);
      item.style.display = matches ? '' : 'none';
    });
  });
}

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
  // Ctrl/Cmd + K for search focus
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    const searchInput = document.querySelector('input[type="search"], input[placeholder*="search" i]');
    if (searchInput) {
      searchInput.focus();
    }
  }

  // Escape to close modals
  if (e.key === 'Escape') {
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => modal.remove());
  }
});

// Smooth scrolling for anchor links
document.addEventListener('click', function(e) {
  if (e.target.matches('a[href^="#"]')) {
    e.preventDefault();
    const target = document.querySelector(e.target.getAttribute('href'));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }
});

// Enhanced tooltips
function initTooltips() {
  const tooltipElements = document.querySelectorAll('[data-tooltip]');

  tooltipElements.forEach(element => {
    element.addEventListener('mouseenter', function(e) {
      const tooltip = document.createElement('div');
      tooltip.className = 'fixed bg-slate-800 text-white text-sm px-2 py-1 rounded shadow-lg z-50 pointer-events-none';
      tooltip.textContent = this.dataset.tooltip;
      document.body.appendChild(tooltip);

      const rect = this.getBoundingClientRect();
      tooltip.style.left = rect.left + (rect.width / 2) - (tooltip.offsetWidth / 2) + 'px';
      tooltip.style.top = rect.top - tooltip.offsetHeight - 5 + 'px';

      this.addEventListener('mouseleave', () => tooltip.remove(), { once: true });
    });
  });
}

// Initialize enhanced features on page load
document.addEventListener('DOMContentLoaded', function() {
  initTooltips();

  // Add loading states to forms
  const forms = document.querySelectorAll('form');
  forms.forEach(form => {
    form.addEventListener('submit', function(e) {
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        const originalText = submitBtn.innerHTML;
        showLoading(submitBtn);
        // Re-enable after 10 seconds as fallback
        setTimeout(() => hideLoading(submitBtn, originalText), 10000);
      }
    });
  });

  // Add confirmation to destructive actions
  const destructiveButtons = document.querySelectorAll('button[data-confirm], a[data-confirm]');
  destructiveButtons.forEach(button => {
    button.addEventListener('click', function(e) {
      const message = this.dataset.confirm || 'Are you sure?';
      if (!confirm(message)) {
        e.preventDefault();
      }
    });
  });
});