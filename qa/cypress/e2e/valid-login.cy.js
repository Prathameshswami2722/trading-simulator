describe('Authentication', () => {
  it('cy01ValidLogin', () => {
    const email = 'cypress-' + crypto.randomUUID() + '@example.test';
    const password = crypto.randomUUID();

    cy.request({
      method: 'POST',
      url: Cypress.env('apiUrl') + '/api/auth/register',
      body: { email, password },
      log: false,
      failOnStatusCode: false,
    }).then(({ status }) => {
      expect(status, 'register a fresh account').to.eq(201);
    });

    cy.intercept('POST', '**/api/auth/login').as('login');
    cy.visit('/login');
    cy.get('#email').type(email);
    cy.get('#password').type(password, { log: false });
    cy.contains('button', 'Sign In').click();
    cy.wait('@login').its('response.statusCode').should('eq', 200);
    cy.location('pathname').should('eq', '/dashboard');
    cy.contains('h1', 'Account overview').should('be.visible');
    cy.contains('button', 'Sign out').should('be.visible');
    cy.get('.account-email').should('have.attr', 'title', email);
  });
});
