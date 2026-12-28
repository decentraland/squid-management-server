import { getPromoteQuery } from '../../src/ports/squids/queries'

describe('when building the promote query', () => {
  let schemaName: string
  let text: string

  describe('and the schema name is a regular one', () => {
    beforeEach(() => {
      schemaName = 'squid_marketplace'
      text = getPromoteQuery('marketplace-squid-server-a-blue-92e812a', schemaName, 'marketplace').text
    })

    it('should use it as a quoted literal in the three statements that need it', () => {
      expect(text.split("'squid_marketplace'")).toHaveLength(4)
    })
  })

  describe('and the schema name contains a quote', () => {
    beforeEach(() => {
      schemaName = "squid_x'y"
      text = getPromoteQuery('x-squid-server-a', schemaName, 'x').text
    })

    it('should escape the quote in the three statements that need it', () => {
      expect(text.split("'squid_x''y'")).toHaveLength(4)
    })

    it('should not include the unescaped name', () => {
      expect(text).not.toContain(schemaName)
    })
  })
})
