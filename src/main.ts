import { gsap } from 'gsap';
import {
  DropdownToggle,
  type DropdownOptions,
  type GroupMode,
  type GroupChangeEventDetail
} from '../lib/DropdownToggle';

declare global {
  interface HTMLElement {
    dropdownToggleInstance?: DropdownToggle;
  }
}

/**
 * This file demonstrates three different group behaviors for DropdownToggle:
 *
 * Default Group:
 * - Multiple dropdowns can be open simultaneously
 * - Opening/closing one doesn't affect others
 * - Show/Hide All button toggles all dropdowns in group
 *
 * Accordion Group:
 * - Only one dropdown can be open at a time
 * - Opening a dropdown immediately closes others
 * - Show/Hide All button toggles all dropdowns in group
 *
 * Accordion Await Group:
 * - Only one dropdown can be open at a time
 * - Opening a dropdown waits for others to finish closing (useful for mega menus)
 * - Show/Hide All button toggles all dropdowns in group
 *
 * Each group has:
 * - Toggle buttons with aria-pressed state
 * - Accessible accordion controls
 * - Smooth animations between states
 *
 * Standalone:
 * - Not in a group, so it can also close on Esc, outside click and focus leave
 * - Swaps its button label and adds open classes
 */

const groups: GroupMode[] = ['multiple', 'single', 'single-await'];
const instances: DropdownToggle[] = [];

/**
 * Records each callback name on the dropdown item, so the Playwright tests can check the order they fired in.
 */
const recordCallback = (name: string) => (dropdownItem: HTMLElement) => {
  dropdownItem.dataset.callbacks = `${dropdownItem.dataset.callbacks ?? ''} ${name}`.trim();
};

/**
 * Option overrides for the Playwright tests, picked with the test query parameter.
 * e.g. localhost:5173/?test=slow
 */
const testOptions: Record<string, DropdownOptions> = {
  'open-on-load': { openOnLoad: true },
  slow: {
    openOptions: { duration: 2, ease: 'none' },
    closeOptions: { duration: 2, ease: 'none' }
  },
  'no-animation': {
    openOptions: { duration: 0, ease: 'none' },
    closeOptions: { duration: 0, ease: 'none' }
  },
  callbacks: {
    onOpenStart: recordCallback('openStart'),
    onOpenEnd: recordCallback('openEnd'),
    onCloseStart: recordCallback('closeStart'),
    onCloseEnd: recordCallback('closeEnd'),
    onDestroy: recordCallback('destroy')
  },
  'custom-tween': {
    openTween: dropdownItem => gsap.fromTo(dropdownItem, { display: 'block', opacity: 0 }, { opacity: 1, duration: 0.3 }),
    closeTween: dropdownItem => gsap.to(dropdownItem, {
      opacity: 0,
      duration: 0.3,
      onComplete: () => {
        gsap.set(dropdownItem, { display: 'none' });
      }
    })
  }
};
const testName = new URLSearchParams(window.location.search).get('test') ?? '';

// Marks the first two dropdowns as open in the markup, as a server-rendered page might
if (testName === 'open-in-markup') {
  document.querySelectorAll('[aria-controls="accordion1"], [aria-controls="accordion2"]').forEach(button => {
    button.setAttribute('aria-expanded', 'true');
  });
}

/*
* Group Change Event
*/
const toggleButtons = document.querySelectorAll('[data-js-dropdown-toggle]');
toggleButtons.forEach(button => {
  // Store the group value
  const group = button.getAttribute('data-js-dropdown-toggle');
  if (!group) return;

  // Add click handler
  button.addEventListener('click', () => {
    const isAllOpen = DropdownToggle.isGroupAllOpen(group);
    if (!isAllOpen) {
      DropdownToggle.openAllInGroup(group);
    } else {
      DropdownToggle.closeAllInGroup(group);
    }
  });

  // Add group change handler for this specific button
  window.addEventListener('DropdownToggle:group-change', (e: Event) => {
    const customEvent = e as CustomEvent<GroupChangeEventDetail>;
    if (customEvent.detail.group === group) {
      button.setAttribute('aria-pressed', String(customEvent.detail.isAllOpen));
      button.innerHTML = `${customEvent.detail.isAllOpen ? 'Hide' : 'Show'} All`;
    }
  });
});

/*
* Initialize Dropdown Toggles
*/
groups.forEach(group => {
  document.querySelectorAll<HTMLElement>(`[data-js-group-${group}] [data-js-dropdown]`).forEach(dropdown => {
    const instance = new DropdownToggle(dropdown, {
      group,
      groupMode: group,
      ...testOptions[testName]
    });
    instance.init();
    instances.push(instance);
    dropdown.dropdownToggleInstance = instance;
  });
});

/*
* Initialize Standalone Dropdown
*/
const standaloneDropdown = document.querySelector<HTMLElement>('[data-js-standalone] [data-js-dropdown]');
if (standaloneDropdown) {
  const instance = new DropdownToggle(standaloneDropdown, {
    buttonLabelEl: '[data-js-dropdown-label]',
    openLabel: 'Show details',
    closeLabel: 'Hide details',
    openClass: 'is-open bg-orange-200',
    closeOnEsc: true,
    closeOnOutsideClick: true,
    closeOnFocusLeave: true,
    ...testOptions[testName]
  });
  instance.init();
  instances.push(instance);
  standaloneDropdown.dropdownToggleInstance = instance;
}
