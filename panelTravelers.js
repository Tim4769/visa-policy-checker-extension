/*
 * Visa Policy Checker: the Travelers view of the side panel.
 * mount(state, onChange) draws it. onChange saves the state and rechecks the
 * trip, so every edit takes effect at once.
 */
(function (root) {
  'use strict';

  const VPC = root.VPC;
  const VPCTravelers = root.VPCTravelers;
  const $ = (id) => document.getElementById(id);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function initialOf(name) {
    return (name.trim()[0] || '?').toUpperCase();
  }

  function addOptions(select, options) {
    for (const [value, label] of options) {
      const option = element('option', '', label);
      option.value = value;
      select.append(option);
    }
  }

  function fillChoices() {
    const countries = VPC.passportOptions();
    addOptions($('passportInput'), [['', 'Choose'], ...countries]);
    addOptions($('residenceInput'),
      [['', 'Choose'], ...countries, ['OTHER', 'Another country']]);
    const kinds = Object.entries(VPCTravelers.KINDS);
    addOptions($('documentKind'), kinds.map(([kind, { label }]) =>
      [kind, label[0].toUpperCase() + label.slice(1)]));
    addOptions($('documentCountry'), [['', 'Choose'],
      [VPCTravelers.AREA, 'Schengen Area'], ...countries]);
  }

  function summaryOf(traveler) {
    if (!traveler.passport) return 'No passport yet';
    const active = traveler.documents.filter((item) => item.isOn);
    const passport = VPC.passportLabel(traveler.passport);
    return [passport, ...active.map(VPCTravelers.documentLabel)].join(', ');
  }

  function mount(state, onChange) {
    const active = () =>
      state.travelers.find((traveler) => traveler.id === state.activeId);

    function select(id) {
      state.activeId = id;
      changed();
    }

    function changed() {
      render();
      onChange();
    }

    function add(traveler) {
      state.travelers.push(traveler);
      select(traveler.id);
    }

    function personButton(traveler) {
      const row = element('button', 'person', '');
      const text = element('span', '', traveler.name || 'Unnamed');
      text.append(element('small', '', summaryOf(traveler)));
      row.append(element('span', 'avatar', initialOf(traveler.name)), text);
      row.setAttribute('role', 'radio');
      row.setAttribute('aria-checked', traveler.id === state.activeId);
      row.addEventListener('click', () => select(traveler.id));
      return row;
    }

    function documentRow(traveler, item, index) {
      const row = element('li', '', '');
      const label = element('label', '', '');
      const box = element('input', '', '');
      box.type = 'checkbox';
      box.checked = item.isOn;
      box.addEventListener('change', () => {
        item.isOn = box.checked;
        changed();
      });
      const name = element('span', item.isOn ? '' : 'off',
        VPCTravelers.documentLabel(item));
      if (item.expires) {
        const expires = VPCTravelers.dateLabel(item.expires);
        name.append(element('small', '', `Expires ${expires}`));
      }
      label.append(box, name);
      const remove = element('button', 'remove', '×');
      remove.setAttribute('aria-label',
        `Remove ${VPCTravelers.documentLabel(item)}`);
      remove.addEventListener('click', () => {
        traveler.documents.splice(index, 1);
        changed();
      });
      row.append(label, remove);
      return row;
    }

    function setValue(input, value) {
      // Leave a box alone while someone is typing in it.
      if (document.activeElement !== input) input.value = value;
    }

    function render() {
      const traveler = active();
      $('travelerList').replaceChildren(...state.travelers.map(personButton));
      $('travelerForm').hidden = !traveler;
      $('documents').hidden = !traveler;
      $('copyTravelerBtn').hidden = !traveler;
      if (!traveler) return;
      setValue($('nameInput'), traveler.name);
      setValue($('passportInput'), traveler.passport);
      setValue($('passportExpires'), traveler.passportExpires);
      setValue($('residenceInput'), traveler.residence);
      $('noDocuments').hidden = traveler.documents.length > 0;
      $('documentList').replaceChildren(...traveler.documents
        .map((item, index) => documentRow(traveler, item, index)));
    }

    const fields = {
      nameInput: 'name', passportInput: 'passport',
      passportExpires: 'passportExpires', residenceInput: 'residence'
    };
    for (const [id, field] of Object.entries(fields)) {
      $(id).addEventListener('input', () => {
        active()[field] = $(id).value;
        changed();
      });
    }

    $('travelerForm').addEventListener('submit', (e) => e.preventDefault());
    $('newTravelerBtn').addEventListener('click', () => {
      add(VPCTravelers.newTraveler(''));
      $('nameInput').value = '';
      $('nameInput').focus();
    });
    $('copyTravelerBtn').addEventListener('click',
      () => add(VPCTravelers.copyOf(active())));
    $('natashaBtn').addEventListener('click',
      () => add(VPCTravelers.natasha()));
    $('deleteTravelerBtn').addEventListener('click', () => {
      if (!confirm(`Delete ${active().name || 'this traveler'}?`)) return;
      state.travelers.splice(state.travelers.indexOf(active()), 1);
      select(state.travelers.length > 0 ? state.travelers[0].id : null);
    });
    $('documentForm').addEventListener('submit', (e) => {
      e.preventDefault();
      active().documents.push(VPCTravelers.newDocument($('documentKind').value,
        $('documentCountry').value, $('documentExpires').value));
      $('documentForm').reset();
      changed();
    });

    fillChoices();
    render();
    return { render };
  }

  root.VPCPanelTravelers = { mount, element, initialOf };
})(typeof self !== 'undefined' ? self : globalThis);
