/**
 * Operation Definition Utilities
 * Functions for working with resource and operation definitions
 */

import { INodeProperties } from "n8n-workflow";
import { IResourceDef, IResourceOperationDef } from "../types";
import { allResourceDefinitions } from "./ResourcesList";

/**
 * Find an operation definition by resource and operation name
 *
 * @param resource - The resource name
 * @param operation - The operation name
 * @returns The operation definition or null if not found
 */
export function getResourceOperationDef(
  resource: string,
  operation: string
): IResourceOperationDef | null {
  for (const resourceDef of allResourceDefinitions) {
    if (resourceDef.resource.value === resource) {
      for (const operationDef of resourceDef.operationDefs) {
        if (operationDef.operation.value === operation) {
          return operationDef;
        }
      }
      break;
    }
  }
  return null;
}

/**
 * Get all node parameters from a resource definition
 *
 * @param resourceDef - The resource definition
 * @returns Array of node properties for all operations
 */
export function getAllResourceNodeParameters(resourceDef: IResourceDef): INodeProperties[] {
  // eslint-disable-next-line n8n-nodes-base/node-param-default-missing
  const operationNodeProperties: INodeProperties = {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    default: resourceDef.operationDefs[0].operation.value,
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: [resourceDef.resource.value],
      },
    },
    options: resourceDef.operationDefs.map((operationDef) => operationDef.operation),
  };

  // Extend each operation's parameters with resource/operation filters
  const filteredOperationParameters = resourceDef.operationDefs.map((operationDef) => {
    return operationDef.parameters.map((parameter) => {
      if (parameter.displayOptions) {
        parameter.displayOptions.show = {
          ...parameter.displayOptions.show,
          resource: [resourceDef.resource.value],
          operation: [operationDef.operation.value],
        };
      } else {
        parameter.displayOptions = {
          show: {
            resource: [resourceDef.resource.value],
            operation: [operationDef.operation.value],
          },
        };
      }
      return parameter;
    });
  });

  return [
    operationNodeProperties,
    ...filteredOperationParameters.flat(),
  ];
}
